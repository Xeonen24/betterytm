#![allow(non_snake_case, non_camel_case_types)]

use std::ffi::c_void;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::WinRT::RoGetActivationFactory;
use windows_core::{
  interface_hierarchy, GUID, HSTRING, HRESULT, IInspectable, IInspectable_Vtbl, IUnknown,
  IUnknownImpl, Interface, Result, RuntimeName,
};

pub const WIDGET_SIZE_SMALL: i32 = 0;

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetContext(pub IInspectable);
interface_hierarchy!(IWidgetContext, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetContext_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub Id: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub DefinitionId: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub Size: unsafe extern "system" fn(*mut c_void, *mut i32) -> HRESULT,
  pub IsActive: unsafe extern "system" fn(*mut c_void, *mut bool) -> HRESULT,
}

unsafe impl Interface for IWidgetContext {
  type Vtable = IWidgetContext_Vtbl;
  const IID: GUID = GUID::from_u128(0x903c518b_40bc_5bc6_88f7_af9d81c0cdc1);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetActionInvokedArgs(pub IInspectable);
interface_hierarchy!(IWidgetActionInvokedArgs, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetActionInvokedArgs_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub WidgetContext: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub Verb: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub Data: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub CustomState: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
}

unsafe impl Interface for IWidgetActionInvokedArgs {
  type Vtable = IWidgetActionInvokedArgs_Vtbl;
  const IID: GUID = GUID::from_u128(0xc593cc57_04b9_52ca_88ad_46fea21ea340);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetContextChangedArgs(pub IInspectable);
interface_hierarchy!(IWidgetContextChangedArgs, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetContextChangedArgs_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub WidgetContext: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
}

unsafe impl Interface for IWidgetContextChangedArgs {
  type Vtable = IWidgetContextChangedArgs_Vtbl;
  const IID: GUID = GUID::from_u128(0x2c226d54_2252_576b_a197_370b28d25c2f);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetInfo(pub IInspectable);
interface_hierarchy!(IWidgetInfo, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetInfo_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub WidgetContext: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub Template: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub Data: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub CustomState: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub LastUpdateTime: unsafe extern "system" fn(*mut c_void, *mut i64) -> HRESULT,
}

unsafe impl Interface for IWidgetInfo {
  type Vtable = IWidgetInfo_Vtbl;
  const IID: GUID = GUID::from_u128(0xcea11f42_a020_5db5_89e2_b7dece4ae5cb);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetUpdateRequestOptions(pub IInspectable);
interface_hierarchy!(IWidgetUpdateRequestOptions, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetUpdateRequestOptions_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub WidgetId: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub Template: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub SetTemplate: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
  pub Data: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub SetData: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
  pub CustomState: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
  pub SetCustomState: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
}

unsafe impl Interface for IWidgetUpdateRequestOptions {
  type Vtable = IWidgetUpdateRequestOptions_Vtbl;
  const IID: GUID = GUID::from_u128(0xb09ca8f7_7424_5687_baaf_7dd6fa639672);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetUpdateRequestOptionsFactory(pub IInspectable);
interface_hierarchy!(IWidgetUpdateRequestOptionsFactory, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetUpdateRequestOptionsFactory_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub CreateInstance:
    unsafe extern "system" fn(*mut c_void, *mut c_void, *mut *mut c_void) -> HRESULT,
}

unsafe impl Interface for IWidgetUpdateRequestOptionsFactory {
  type Vtable = IWidgetUpdateRequestOptionsFactory_Vtbl;
  const IID: GUID = GUID::from_u128(0xe0e00af8_1d10_57a8_9419_3f568e854daa);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetManager(pub IInspectable);
interface_hierarchy!(IWidgetManager, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetManager_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub UpdateWidget: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
  pub GetWidgetIds:
    unsafe extern "system" fn(*mut c_void, *mut u32, *mut *mut *mut c_void) -> HRESULT,
  pub GetWidgetInfo:
    unsafe extern "system" fn(*mut c_void, *mut c_void, *mut *mut c_void) -> HRESULT,
  pub GetWidgetInfos:
    unsafe extern "system" fn(*mut c_void, *mut u32, *mut *mut *mut c_void) -> HRESULT,
  pub DeleteWidget: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
}

unsafe impl Interface for IWidgetManager {
  type Vtable = IWidgetManager_Vtbl;
  const IID: GUID = GUID::from_u128(0x71cb10c0_671e_48e3_b995_207940397123);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetManagerStatics(pub IInspectable);
interface_hierarchy!(IWidgetManagerStatics, IUnknown, IInspectable);

#[repr(C)]
pub struct IWidgetManagerStatics_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub GetDefault: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HRESULT,
}

unsafe impl Interface for IWidgetManagerStatics {
  type Vtable = IWidgetManagerStatics_Vtbl;
  const IID: GUID = GUID::from_u128(0x7f233b06_28e5_5e2b_8c04_a4fa747c28c7);
}

#[repr(transparent)]
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IWidgetProvider(pub IInspectable);
interface_hierarchy!(IWidgetProvider, IUnknown, IInspectable);

impl RuntimeName for IWidgetProvider {
  const NAME: &'static str = "Microsoft.Windows.Widgets.Providers.IWidgetProvider";
}

#[repr(C)]
pub struct IWidgetProvider_Vtbl {
  pub base__: IInspectable_Vtbl,
  pub CreateWidget: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
  pub DeleteWidget: unsafe extern "system" fn(*mut c_void, *mut c_void, *mut c_void) -> HRESULT,
  pub OnActionInvoked: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
  pub OnWidgetContextChanged: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
  pub Activate: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
  pub Deactivate: unsafe extern "system" fn(*mut c_void, *mut c_void) -> HRESULT,
}

unsafe impl Interface for IWidgetProvider {
  type Vtable = IWidgetProvider_Vtbl;
  const IID: GUID = GUID::from_u128(0x5c5774cc_72a0_452d_b9ed_075c0dd25eed);
}

pub trait IWidgetProvider_Impl: IUnknownImpl {
  fn create_widget(&self, widget_context: *mut c_void) -> HRESULT;
  fn delete_widget(&self, widget_id: *mut c_void, custom_state: *mut c_void) -> HRESULT;
  fn on_action_invoked(&self, action_invoked_args: *mut c_void) -> HRESULT;
  fn on_widget_context_changed(&self, context_changed_args: *mut c_void) -> HRESULT;
  fn activate(&self, widget_context: *mut c_void) -> HRESULT;
  fn deactivate(&self, widget_id: *mut c_void) -> HRESULT;
}

impl IWidgetProvider_Vtbl {
  pub const fn new<Identity: IWidgetProvider_Impl, const OFFSET: isize>() -> Self {
    unsafe extern "system" fn CreateWidget<Identity: IWidgetProvider_Impl, const OFFSET: isize>(
      this: *mut c_void,
      widget_context: *mut c_void,
    ) -> HRESULT {
      let this_ref: &Identity = unsafe { &*((this as *const *const ()).offset(OFFSET) as *const Identity) };
      this_ref.create_widget(widget_context)
    }
    unsafe extern "system" fn DeleteWidget<Identity: IWidgetProvider_Impl, const OFFSET: isize>(
      this: *mut c_void,
      widget_id: *mut c_void,
      custom_state: *mut c_void,
    ) -> HRESULT {
      let this_ref: &Identity = unsafe { &*((this as *const *const ()).offset(OFFSET) as *const Identity) };
      this_ref.delete_widget(widget_id, custom_state)
    }
    unsafe extern "system" fn OnActionInvoked<
      Identity: IWidgetProvider_Impl,
      const OFFSET: isize,
    >(
      this: *mut c_void,
      action_invoked_args: *mut c_void,
    ) -> HRESULT {
      let this_ref: &Identity = unsafe { &*((this as *const *const ()).offset(OFFSET) as *const Identity) };
      this_ref.on_action_invoked(action_invoked_args)
    }
    unsafe extern "system" fn OnWidgetContextChanged<
      Identity: IWidgetProvider_Impl,
      const OFFSET: isize,
    >(
      this: *mut c_void,
      context_changed_args: *mut c_void,
    ) -> HRESULT {
      let this_ref: &Identity = unsafe { &*((this as *const *const ()).offset(OFFSET) as *const Identity) };
      this_ref.on_widget_context_changed(context_changed_args)
    }
    unsafe extern "system" fn Activate<Identity: IWidgetProvider_Impl, const OFFSET: isize>(
      this: *mut c_void,
      widget_context: *mut c_void,
    ) -> HRESULT {
      let this_ref: &Identity = unsafe { &*((this as *const *const ()).offset(OFFSET) as *const Identity) };
      this_ref.activate(widget_context)
    }
    unsafe extern "system" fn Deactivate<Identity: IWidgetProvider_Impl, const OFFSET: isize>(
      this: *mut c_void,
      widget_id: *mut c_void,
    ) -> HRESULT {
      let this_ref: &Identity = unsafe { &*((this as *const *const ()).offset(OFFSET) as *const Identity) };
      this_ref.deactivate(widget_id)
    }

    Self {
      base__: IInspectable_Vtbl::new::<Identity, IWidgetProvider, OFFSET>(),
      CreateWidget: CreateWidget::<Identity, OFFSET>,
      DeleteWidget: DeleteWidget::<Identity, OFFSET>,
      OnActionInvoked: OnActionInvoked::<Identity, OFFSET>,
      OnWidgetContextChanged: OnWidgetContextChanged::<Identity, OFFSET>,
      Activate: Activate::<Identity, OFFSET>,
      Deactivate: Deactivate::<Identity, OFFSET>,
    }
  }

  pub fn matches(iid: &GUID) -> bool {
    iid == &<IWidgetProvider as Interface>::IID
  }
}

pub unsafe fn hstring_from_abi_owned(raw: *mut c_void) -> String {
  if raw.is_null() {
    return String::new();
  }
  let hstring: HSTRING = unsafe { std::mem::transmute(raw) };
  hstring.to_string_lossy()
}

pub unsafe fn hstring_from_abi_borrowed(raw: *mut c_void) -> String {
  if raw.is_null() {
    return String::new();
  }
  let hstring_ref: &HSTRING = unsafe { &*(&raw as *const *mut c_void as *const HSTRING) };
  hstring_ref.to_string_lossy()
}

fn hstring_as_abi(value: &HSTRING) -> *mut c_void {
  unsafe { *(value as *const HSTRING as *const *mut c_void) }
}

pub fn read_widget_context(raw_context: *mut c_void) -> Result<(String, i32, bool)> {
  let context = unsafe { IWidgetContext::from_raw_borrowed(&raw_context) }
    .ok_or_else(|| windows_core::Error::from(windows::Win32::Foundation::E_POINTER))?;

  let mut raw_id: *mut c_void = std::ptr::null_mut();
  unsafe { (Interface::vtable(context).Id)(Interface::as_raw(context), &mut raw_id).ok()? };
  let id = unsafe { hstring_from_abi_owned(raw_id) };

  let mut size: i32 = WIDGET_SIZE_SMALL;
  unsafe { (Interface::vtable(context).Size)(Interface::as_raw(context), &mut size).ok()? };

  let mut is_active = false;
  unsafe { (Interface::vtable(context).IsActive)(Interface::as_raw(context), &mut is_active).ok()? };

  Ok((id, size, is_active))
}

pub fn read_action_args(raw_args: *mut c_void) -> Result<(String, String, String)> {
  let args = unsafe { IWidgetActionInvokedArgs::from_raw_borrowed(&raw_args) }
    .ok_or_else(|| windows_core::Error::from(windows::Win32::Foundation::E_POINTER))?;

  let mut raw_context: *mut c_void = std::ptr::null_mut();
  unsafe {
    (Interface::vtable(args).WidgetContext)(Interface::as_raw(args), &mut raw_context).ok()?
  };
  let widget_id = if !raw_context.is_null() {
    let owned_context = unsafe { IWidgetContext::from_raw(raw_context) };
    let mut raw_id: *mut c_void = std::ptr::null_mut();
    unsafe {
      (Interface::vtable(&owned_context).Id)(Interface::as_raw(&owned_context), &mut raw_id).ok()?
    };
    unsafe { hstring_from_abi_owned(raw_id) }
  } else {
    String::new()
  };

  let mut raw_verb: *mut c_void = std::ptr::null_mut();
  unsafe { (Interface::vtable(args).Verb)(Interface::as_raw(args), &mut raw_verb).ok()? };
  let verb = unsafe { hstring_from_abi_owned(raw_verb) };

  let mut raw_data: *mut c_void = std::ptr::null_mut();
  unsafe { (Interface::vtable(args).Data)(Interface::as_raw(args), &mut raw_data).ok()? };
  let data = unsafe { hstring_from_abi_owned(raw_data) };

  Ok((widget_id, verb, data))
}

pub fn read_context_changed_args(raw_args: *mut c_void) -> Result<(String, i32, bool)> {
  let args = unsafe { IWidgetContextChangedArgs::from_raw_borrowed(&raw_args) }
    .ok_or_else(|| windows_core::Error::from(windows::Win32::Foundation::E_POINTER))?;

  let mut raw_context: *mut c_void = std::ptr::null_mut();
  unsafe {
    (Interface::vtable(args).WidgetContext)(Interface::as_raw(args), &mut raw_context).ok()?
  };
  if raw_context.is_null() {
    return Err(windows_core::Error::from(windows::Win32::Foundation::E_POINTER));
  }
  let owned_context = unsafe { IWidgetContext::from_raw(raw_context) };
  read_widget_context(owned_context.as_raw())
}

pub fn get_widget_manager() -> Result<IWidgetManager> {
  let class_name = HSTRING::from("Microsoft.Windows.Widgets.Providers.WidgetManager");
  let statics: IWidgetManagerStatics = unsafe { RoGetActivationFactory(&class_name)? };
  let mut raw_manager: *mut c_void = std::ptr::null_mut();
  unsafe {
    (Interface::vtable(&statics).GetDefault)(Interface::as_raw(&statics), &mut raw_manager).ok()?
  };
  if raw_manager.is_null() {
    return Err(windows_core::Error::from(windows::Win32::Foundation::E_FAIL));
  }
  Ok(unsafe { IWidgetManager::from_raw(raw_manager) })
}

pub fn create_update_options(
  widget_id: &str,
  template_json: &str,
  data_json: &str,
) -> Result<IWidgetUpdateRequestOptions> {
  let class_name =
    HSTRING::from("Microsoft.Windows.Widgets.Providers.WidgetUpdateRequestOptions");
  let factory: IWidgetUpdateRequestOptionsFactory =
    unsafe { RoGetActivationFactory(&class_name)? };

  let h_id = HSTRING::from(widget_id);
  let mut raw_options: *mut c_void = std::ptr::null_mut();
  unsafe {
    (Interface::vtable(&factory).CreateInstance)(
      Interface::as_raw(&factory),
      hstring_as_abi(&h_id),
      &mut raw_options,
    )
    .ok()?
  };
  if raw_options.is_null() {
    return Err(windows_core::Error::from(windows::Win32::Foundation::E_FAIL));
  }

  let options = unsafe { IWidgetUpdateRequestOptions::from_raw(raw_options) };
  let h_template = HSTRING::from(template_json);
  let h_data = HSTRING::from(data_json);
  unsafe {
    (Interface::vtable(&options).SetTemplate)(
      Interface::as_raw(&options),
      hstring_as_abi(&h_template),
    )
    .ok()?;
    (Interface::vtable(&options).SetData)(Interface::as_raw(&options), hstring_as_abi(&h_data))
      .ok()?;
  }

  Ok(options)
}

pub fn push_widget_update(widget_id: &str, template_json: &str, data_json: &str) -> Result<()> {
  let manager = get_widget_manager()?;
  let options = create_update_options(widget_id, template_json, data_json)?;
  unsafe {
    (Interface::vtable(&manager).UpdateWidget)(Interface::as_raw(&manager), options.as_raw()).ok()
  }
}

pub fn list_existing_widgets() -> Result<Vec<(String, i32, bool)>> {
  let manager = get_widget_manager()?;
  let mut count: u32 = 0;
  let mut raw_array: *mut *mut c_void = std::ptr::null_mut();
  unsafe {
    (Interface::vtable(&manager).GetWidgetInfos)(
      Interface::as_raw(&manager),
      &mut count,
      &mut raw_array,
    )
    .ok()?
  };

  let mut widgets = Vec::new();
  if !raw_array.is_null() {
    let slice = unsafe { std::slice::from_raw_parts(raw_array, count as usize) };
    for &raw_info in slice {
      if raw_info.is_null() {
        continue;
      }
      let info = unsafe { IWidgetInfo::from_raw(raw_info) };
      let mut raw_ctx: *mut c_void = std::ptr::null_mut();
      if unsafe {
        (Interface::vtable(&info).WidgetContext)(Interface::as_raw(&info), &mut raw_ctx)
      }
      .is_ok()
        && !raw_ctx.is_null()
      {
        let ctx = unsafe { IWidgetContext::from_raw(raw_ctx) };
        if let Ok(entry) = read_widget_context(ctx.as_raw()) {
          widgets.push(entry);
        }
      }
    }
    unsafe { CoTaskMemFree(Some(raw_array as *const c_void)) };
  }

  Ok(widgets)
}
