#![windows_subsystem = "windows"]

mod cards;
mod ipc;
mod widgets_abi;

use cards::{build_card_data_json, template_for_size};
use ipc::{
  create_state_update_event, read_current_state, send_command_to_betterytm,
  wait_for_state_or_shutdown,
};
use std::collections::HashMap;
use std::ffi::c_void;
use std::sync::{Arc, Mutex};
use std::thread;
use widgets_abi::{
  hstring_from_abi_borrowed, list_existing_widgets, push_widget_update, read_action_args,
  read_context_changed_args, read_widget_context, IWidgetProvider, IWidgetProvider_Impl,
};
use windows::Win32::Foundation::{CloseHandle, CLASS_E_NOAGGREGATION, HANDLE, S_OK};
use windows::Win32::System::Com::{
  CoRegisterClassObject, CoRevokeClassObject, IClassFactory, IClassFactory_Impl,
  CLSCTX_LOCAL_SERVER, REGCLS_MULTIPLEUSE,
};
use windows::Win32::System::Threading::{CreateEventW, SetEvent, WaitForSingleObject, INFINITE};
use windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED};
use windows_core::{implement, BOOL, GUID, HRESULT, IUnknown, Interface};

pub const PROVIDER_CLSID: GUID = GUID::from_u128(0xb7e1a420_8f3c_4a9e_9d15_3c6e7b4a2f10);

#[derive(Debug, Clone)]
struct TrackedWidget {
  size: i32,
  is_active: bool,
}

#[derive(Clone)]
struct SharedRegistry {
  widgets: Arc<Mutex<HashMap<String, TrackedWidget>>>,
  shutdown_event_raw: isize,
}

impl SharedRegistry {
  fn new(shutdown_event: HANDLE) -> Self {
    Self {
      widgets: Arc::new(Mutex::new(HashMap::new())),
      shutdown_event_raw: shutdown_event.0 as isize,
    }
  }

  fn shutdown_handle(&self) -> HANDLE {
    HANDLE(self.shutdown_event_raw as *mut c_void)
  }

  fn upsert_and_render(&self, widget_id: String, size: i32, is_active: bool) {
    if widget_id.is_empty() {
      return;
    }
    if let Ok(mut map) = self.widgets.lock() {
      map.insert(widget_id.clone(), TrackedWidget { size, is_active });
    }
    let state = read_current_state();
    let template = template_for_size(size);
    let data = build_card_data_json(&state);
    let _ = push_widget_update(&widget_id, template, &data);
  }

  fn set_active(&self, widget_id: &str, active: bool) {
    let maybe_size = {
      let Ok(mut map) = self.widgets.lock() else {
        return;
      };
      if let Some(entry) = map.get_mut(widget_id) {
        entry.is_active = active;
        Some(entry.size)
      } else {
        None
      }
    };
    if active {
      if let Some(size) = maybe_size {
        let state = read_current_state();
        let _ = push_widget_update(widget_id, template_for_size(size), &build_card_data_json(&state));
      }
    }
  }

  fn remove(&self, widget_id: &str) {
    let is_empty = {
      let Ok(mut map) = self.widgets.lock() else {
        return;
      };
      map.remove(widget_id);
      map.is_empty()
    };
    if is_empty {
      let _ = unsafe { SetEvent(self.shutdown_handle()) };
    }
  }

  fn push_all(&self) {
    let snapshot: Vec<(String, i32)> = {
      let Ok(map) = self.widgets.lock() else {
        return;
      };
      map
        .iter()
        .map(|(id, tracked)| (id.clone(), tracked.size))
        .collect()
    };
    if snapshot.is_empty() {
      return;
    }
    let state = read_current_state();
    let data = build_card_data_json(&state);
    for (widget_id, size) in snapshot {
      let _ = push_widget_update(&widget_id, template_for_size(size), &data);
    }
  }
}

#[implement(IWidgetProvider)]
struct BetterYtmWidgetProvider {
  registry: SharedRegistry,
}

impl IWidgetProvider_Impl for BetterYtmWidgetProvider_Impl {
  fn create_widget(&self, widget_context: *mut c_void) -> HRESULT {
    if let Ok((id, size, is_active)) = read_widget_context(widget_context) {
      self.registry.upsert_and_render(id, size, is_active);
    }
    S_OK
  }

  fn delete_widget(&self, widget_id: *mut c_void, _custom_state: *mut c_void) -> HRESULT {
    let id = unsafe { hstring_from_abi_borrowed(widget_id) };
    if !id.is_empty() {
      self.registry.remove(&id);
    }
    S_OK
  }

  fn on_action_invoked(&self, action_invoked_args: *mut c_void) -> HRESULT {
    if let Ok((_widget_id, verb, _data)) = read_action_args(action_invoked_args) {
      match verb.as_str() {
        "playPause" | "next" | "previous" | "showMain" => {
          let _ = send_command_to_betterytm(verb.as_str());
        }
        _ => {}
      }
      self.registry.push_all();
    }
    S_OK
  }

  fn on_widget_context_changed(&self, context_changed_args: *mut c_void) -> HRESULT {
    if let Ok((id, size, is_active)) = read_context_changed_args(context_changed_args) {
      self.registry.upsert_and_render(id, size, is_active);
    }
    S_OK
  }

  fn activate(&self, widget_context: *mut c_void) -> HRESULT {
    if let Ok((id, size, _)) = read_widget_context(widget_context) {
      self.registry.upsert_and_render(id, size, true);
    }
    S_OK
  }

  fn deactivate(&self, widget_id: *mut c_void) -> HRESULT {
    let id = unsafe { hstring_from_abi_borrowed(widget_id) };
    if !id.is_empty() {
      self.registry.set_active(&id, false);
    }
    S_OK
  }
}

#[implement(IClassFactory)]
struct BetterYtmWidgetProviderFactory {
  registry: SharedRegistry,
}

impl IClassFactory_Impl for BetterYtmWidgetProviderFactory_Impl {
  fn CreateInstance(
    &self,
    punkouter: windows_core::Ref<'_, IUnknown>,
    riid: *const GUID,
    ppvobject: *mut *mut c_void,
  ) -> windows_core::Result<()> {
    if ppvobject.is_null() {
      return Err(windows_core::Error::from(windows::Win32::Foundation::E_POINTER));
    }
    unsafe { *ppvobject = std::ptr::null_mut() };

    if !punkouter.is_null() {
      return Err(windows_core::Error::from(CLASS_E_NOAGGREGATION));
    }

    if riid.is_null() {
      return Err(windows_core::Error::from(windows::Win32::Foundation::E_POINTER));
    }

    let provider: IWidgetProvider = BetterYtmWidgetProvider {
      registry: self.registry.clone(),
    }
    .into();

    unsafe { provider.query(riid, ppvobject).ok() }
  }

  fn LockServer(&self, _flock: BOOL) -> windows_core::Result<()> {
    Ok(())
  }
}

fn main() {
  if unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_err() {
    return;
  }

  let Ok(shutdown_event) = (unsafe { CreateEventW(None, true, false, None) }) else {
    unsafe { RoUninitialize() };
    return;
  };

  let registry = SharedRegistry::new(shutdown_event);

  if let Ok(existing) = list_existing_widgets() {
    for (id, size, is_active) in existing {
      registry.upsert_and_render(id, size, is_active);
    }
  }

  let factory: IClassFactory = BetterYtmWidgetProviderFactory {
    registry: registry.clone(),
  }
  .into();

  let cookie = unsafe {
    CoRegisterClassObject(
      &PROVIDER_CLSID,
      &factory,
      CLSCTX_LOCAL_SERVER,
      REGCLS_MULTIPLEUSE,
    )
  };

  if let Ok(registration_cookie) = cookie {
    let watcher_registry = registry.clone();
    let watcher_thread = thread::spawn(move || {
      let ro_ok = unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_ok();
      let Some(state_event) = create_state_update_event() else {
        if ro_ok {
          unsafe { RoUninitialize() };
        }
        return;
      };
      let mut last_state = read_current_state();
      loop {
        let should_exit =
          wait_for_state_or_shutdown(state_event, watcher_registry.shutdown_handle(), 10_000);
        if should_exit {
          break;
        }
        let next_state = read_current_state();
        if next_state != last_state {
          last_state = next_state;
          watcher_registry.push_all();
        }
      }
      let _ = unsafe { CloseHandle(state_event) };
      if ro_ok {
        unsafe { RoUninitialize() };
      }
    });

    let _ = unsafe { WaitForSingleObject(shutdown_event, INFINITE) };
    let _ = watcher_thread.join();
    let _ = unsafe { CoRevokeClassObject(registration_cookie) };
  }

  let _ = unsafe { CloseHandle(shutdown_event) };
  unsafe { RoUninitialize() };
}
