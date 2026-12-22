import type {
  BrowseCardItem,
  BrowseChip,
  BrowseSection,
  LyricsData,
  LyricsLine,
  QueueItem,
  SearchResultItem,
} from "../types/player";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as JsonRecord;
  }
  return null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function extractRunsText(node: unknown): string {
  const record = asRecord(node);
  if (!record) return "";
  if (typeof record.simpleText === "string") {
    return record.simpleText;
  }
  const runs = asArray(record.runs);
  if (runs.length === 0) return "";
  return runs
    .map((run) => {
      const runRecord = asRecord(run);
      return runRecord && typeof runRecord.text === "string" ? runRecord.text : "";
    })
    .join("");
}

function normalizeImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  return trimmed;
}

function extractBestThumbnail(thumbnailNode: unknown): string {
  const root = asRecord(thumbnailNode);
  if (!root) return "";
  const musicThumb =
    asRecord(root.musicThumbnailRenderer) ??
    asRecord(root.croppedSquareThumbnailRenderer);
  const thumbSource = musicThumb
    ? asRecord(musicThumb.thumbnail)
    : asRecord(root.thumbnail) ?? root;
  const thumbnails = asArray(thumbSource?.thumbnails);
  if (thumbnails.length === 0) return "";

  let bestUrl = "";
  let bestArea = -1;
  for (const entry of thumbnails) {
    const thumbRecord = asRecord(entry);
    if (!thumbRecord || typeof thumbRecord.url !== "string") continue;
    const width = typeof thumbRecord.width === "number" ? thumbRecord.width : 0;
    const height = typeof thumbRecord.height === "number" ? thumbRecord.height : 0;
    const area = width * height;
    if (area >= bestArea) {
      bestArea = area;
      bestUrl = normalizeImageUrl(thumbRecord.url);
    }
  }
  return bestUrl;
}

function extractWatchEndpoint(endpointNode: unknown): {
  videoId: string | null;
  playlistId: string | null;
} {
  const record = asRecord(endpointNode);
  if (!record) return { videoId: null, playlistId: null };
  const watchEndpoint = asRecord(record.watchEndpoint);
  if (watchEndpoint) {
    return {
      videoId: typeof watchEndpoint.videoId === "string" ? watchEndpoint.videoId : null,
      playlistId: typeof watchEndpoint.playlistId === "string" ? watchEndpoint.playlistId : null,
    };
  }
  const watchPlaylistEndpoint = asRecord(record.watchPlaylistEndpoint);
  if (watchPlaylistEndpoint) {
    return {
      videoId: null,
      playlistId:
        typeof watchPlaylistEndpoint.playlistId === "string"
          ? watchPlaylistEndpoint.playlistId
          : null,
    };
  }
  return { videoId: null, playlistId: null };
}

function extractBrowseId(endpointNode: unknown): string | null {
  const record = asRecord(endpointNode);
  if (!record) return null;
  const browseEndpoint = asRecord(record.browseEndpoint);
  if (browseEndpoint && typeof browseEndpoint.browseId === "string") {
    return browseEndpoint.browseId;
  }
  return null;
}

function extractFirstRunNavigation(textNode: unknown): unknown {
  const record = asRecord(textNode);
  const runs = asArray(record?.runs);
  for (const run of runs) {
    const runRecord = asRecord(run);
    if (runRecord?.navigationEndpoint) {
      return runRecord.navigationEndpoint;
    }
  }
  return null;
}

function unwrapSectionEntries(rawSections: unknown[]): JsonRecord[] {
  const flattened: JsonRecord[] = [];
  for (const rawSection of rawSections) {
    const section = asRecord(rawSection);
    if (!section) continue;
    const itemSection = asRecord(section.itemSectionRenderer);
    if (itemSection) {
      flattened.push(...unwrapSectionEntries(asArray(itemSection.contents)));
      continue;
    }
    flattened.push(section);
  }
  return flattened;
}

export interface ParsedNextResult {
  queueItems: QueueItem[];
  lyricsBrowseId: string | null;
  relatedBrowseId: string | null;
  currentVideoId: string | null;
  isContinuation?: boolean;
  isDomSnapshot?: boolean;
}

export function mergeQueueItems(
  previous: QueueItem[],
  parsed: ParsedNextResult,
  activeVideoId: string,
  preserveExistingOrder = false
): QueueItem[] {
  if (parsed.queueItems.length === 0) {
    return previous;
  }

  if (parsed.isContinuation) {
    const seen = new Set(previous.map((item) => item.videoId));
    const merged: QueueItem[] = [...previous];
    for (const candidate of parsed.queueItems) {
      if (seen.has(candidate.videoId)) continue;
      seen.add(candidate.videoId);
      merged.push({
        ...candidate,
        selected: activeVideoId ? candidate.videoId === activeVideoId : candidate.selected,
        index: merged.length,
        isAutomix: true,
      });
    }
    return merged;
  }

  // Keep the initial queue order intact once established when navigating inside the queue
  const targetVideoId = activeVideoId || parsed.currentVideoId || "";
  const previousContainsTarget =
    Boolean(targetVideoId) && previous.some((item) => item.videoId === targetVideoId);
  if (preserveExistingOrder && previous.length > 0 && (previousContainsTarget || !targetVideoId)) {
    const seen = new Set(previous.map((item) => item.videoId));
    const appendedAutomix: QueueItem[] = [];
    for (const candidate of parsed.queueItems) {
      if (!candidate.isAutomix || seen.has(candidate.videoId)) continue;
      seen.add(candidate.videoId);
      appendedAutomix.push({
        ...candidate,
        selected: false,
        index: previous.length + appendedAutomix.length,
        isAutomix: true,
      });
    }
    const base = previous.map((item, index) => ({
      ...item,
      selected: targetVideoId ? item.videoId === targetVideoId : item.selected,
      index,
    }));
    return appendedAutomix.length > 0 ? [...base, ...appendedAutomix] : base;
  }

  // Never let a partial 1-item snapshot overwrite a real multi-item queue containing the active track
  if (
    parsed.queueItems.length === 1 &&
    previous.length > 1 &&
    targetVideoId &&
    previous.some((item) => item.videoId === targetVideoId)
  ) {
    return previous;
  }

  // Preserve previously fetched Auto-play items when a DOM snapshot only reflects the primary playlist
  const incomingHasAutomix = parsed.queueItems.some((item) => Boolean(item.isAutomix));
  const previousAutomix = previous.filter((item) => Boolean(item.isAutomix));
  if (parsed.isDomSnapshot && !incomingHasAutomix && previousAutomix.length > 0) {
    const previousPrimary = previous.filter((item) => !item.isAutomix);
    const samePrimaryList =
      previousPrimary.length === parsed.queueItems.length &&
      previousPrimary.every((item, index) => item.videoId === parsed.queueItems[index].videoId);
    if (samePrimaryList) {
      const seen = new Set<string>();
      const preserved: QueueItem[] = [];
      for (const item of [...parsed.queueItems, ...previousAutomix]) {
        if (seen.has(item.videoId)) continue;
        seen.add(item.videoId);
        preserved.push({
          ...item,
          selected: targetVideoId ? item.videoId === targetVideoId : item.selected,
          index: preserved.length,
        });
      }
      return preserved;
    }
  }

  return parsed.queueItems.map((item, index) => ({
    ...item,
    selected: targetVideoId ? item.videoId === targetVideoId : item.selected,
    index,
  }));
}

export function parseNextPayload(payload: unknown): ParsedNextResult {
  const root = asRecord(payload);
  if (!root) {
    return {
      queueItems: [],
      lyricsBrowseId: null,
      relatedBrowseId: null,
      currentVideoId: null,
      isContinuation: false,
    };
  }

  // Handle YTM Auto-play continuation payloads (playlistPanelContinuation)
  const contContents = asRecord(root.continuationContents);
  const panelContinuation = asRecord(contContents?.playlistPanelContinuation);
  if (panelContinuation) {
    const contItems = asArray(panelContinuation.contents);
    const queueItems: QueueItem[] = [];
    for (const rawItem of contItems) {
      const itemRecord = asRecord(rawItem);
      const panelVideo =
        asRecord(itemRecord?.playlistPanelVideoRenderer) ??
        asRecord(
          asRecord(asRecord(itemRecord?.playlistPanelVideoWrapperRenderer)?.primaryRenderer)
            ?.playlistPanelVideoRenderer
        );
      if (!panelVideo) continue;
      const navigation = extractWatchEndpoint(panelVideo.navigationEndpoint);
      const videoId =
        typeof panelVideo.videoId === "string"
          ? panelVideo.videoId
          : navigation.videoId ?? "";
      if (!videoId) continue;
      queueItems.push({
        videoId,
        playlistId: navigation.playlistId,
        title: extractRunsText(panelVideo.title) || "Unknown Track",
        artist: extractRunsText(panelVideo.longBylineText) || extractRunsText(panelVideo.shortBylineText),
        durationText: extractRunsText(panelVideo.lengthText),
        artworkUrl: extractBestThumbnail(panelVideo.thumbnail),
        selected: Boolean(panelVideo.selected),
        index: queueItems.length,
        isAutomix: true,
      });
    }
    return {
      queueItems,
      lyricsBrowseId: null,
      relatedBrowseId: null,
      currentVideoId: null,
      isContinuation: true,
    };
  }

  const currentVideoEndpoint = asRecord(root.currentVideoEndpoint);
  const watchFromRoot = extractWatchEndpoint(currentVideoEndpoint);
  const contents = asRecord(root.contents);
  const watchRenderer = asRecord(contents?.singleColumnMusicWatchNextResultsRenderer);
  const tabbed = asRecord(watchRenderer?.tabbedRenderer);
  const watchNextTabbed = asRecord(tabbed?.watchNextTabbedResultsRenderer);
  const tabs = asArray(watchNextTabbed?.tabs);

  const queueItems: QueueItem[] = [];
  let lyricsBrowseId: string | null = null;
  let relatedBrowseId: string | null = null;
  let currentVideoId: string | null = watchFromRoot.videoId;
  let isDomSnapshot = false;

  for (const rawTab of tabs) {
    const tabWrapper = asRecord(rawTab);
    const tabRenderer = asRecord(tabWrapper?.tabRenderer);
    if (!tabRenderer) continue;

    const browseId = extractBrowseId(tabRenderer.endpoint);
    const tabTitle = typeof tabRenderer.title === "string" ? tabRenderer.title.toLowerCase() : "";
    if (browseId && (browseId.startsWith("MPLYt") || tabTitle.includes("lyric"))) {
      lyricsBrowseId = browseId;
    } else if (browseId && (browseId.startsWith("MPTRt") || tabTitle.includes("related"))) {
      relatedBrowseId = browseId;
    }

    const tabContent = asRecord(tabRenderer.content);
    const musicQueue = asRecord(tabContent?.musicQueueRenderer);
    const queueContent = asRecord(musicQueue?.content);
    const playlistPanel = asRecord(queueContent?.playlistPanelRenderer);
    if (playlistPanel?.betterytmSource === "dom") {
      isDomSnapshot = true;
    }
    const panelItems = asArray(playlistPanel?.contents);

    panelItems.forEach((rawItem) => {
      const itemRecord = asRecord(rawItem);
      const panelVideo =
        asRecord(itemRecord?.playlistPanelVideoRenderer) ??
        asRecord(
          asRecord(asRecord(itemRecord?.playlistPanelVideoWrapperRenderer)?.primaryRenderer)
            ?.playlistPanelVideoRenderer
        );

      if (!panelVideo) return;

      const navigation = extractWatchEndpoint(panelVideo.navigationEndpoint);
      const videoId =
        typeof panelVideo.videoId === "string"
          ? panelVideo.videoId
          : navigation.videoId ?? "";

      if (!videoId) return;

      const isSelected = Boolean(panelVideo.selected);
      if (isSelected) {
        currentVideoId = videoId;
      }

      queueItems.push({
        videoId,
        playlistId: navigation.playlistId,
        title: extractRunsText(panelVideo.title) || "Unknown Track",
        artist: extractRunsText(panelVideo.longBylineText) || extractRunsText(panelVideo.shortBylineText),
        durationText: extractRunsText(panelVideo.lengthText),
        artworkUrl: extractBestThumbnail(panelVideo.thumbnail),
        selected: isSelected,
        index: queueItems.length,
        isAutomix: Boolean(panelVideo.betterytmIsAutomix),
      });
    });
  }

  return {
    queueItems,
    lyricsBrowseId,
    relatedBrowseId,
    currentVideoId,
    isDomSnapshot,
  };
}

export function parseLrcLyrics(lrcText: string, source: string): LyricsData | null {
  const rawLines = lrcText.split(/\r?\n/);
  const timedLines: LyricsLine[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed.startsWith("[")) continue;
    const closeBracket = trimmed.indexOf("]");
    if (closeBracket <= 1) continue;

    const timestampPart = trimmed.slice(1, closeBracket);
    const textPart = trimmed.slice(closeBracket + 1).trim();
    if (!textPart) continue;

    const colonIndex = timestampPart.indexOf(":");
    if (colonIndex <= 0) continue;
    const minutes = Number(timestampPart.slice(0, colonIndex));
    const seconds = Number(timestampPart.slice(colonIndex + 1));
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) continue;

    const startMs = Math.round((minutes * 60 + seconds) * 1000);
    timedLines.push({ text: textPart, startMs });
  }

  if (timedLines.length === 0) {
    return null;
  }

  timedLines.sort((left, right) => (left.startMs ?? 0) - (right.startMs ?? 0));
  return {
    lines: timedLines,
    plainText: timedLines.map((line) => line.text).join("\n"),
    source,
    isSynced: true,
  };
}

export function parseLyricsPayload(payload: unknown): LyricsData | null {
  const root = asRecord(payload);
  if (!root) return null;

  const contents = asRecord(root.contents);
  const sectionList = asRecord(contents?.sectionListRenderer);
  const sectionContents = asArray(sectionList?.contents);

  for (const section of sectionContents) {
    const sectionRecord = asRecord(section);
    if (!sectionRecord) continue;

    const timedLyrics = asRecord(sectionRecord.elementRenderer) ?? asRecord(sectionRecord.timedLyricsRenderer);
    if (timedLyrics) {
      const syncedData = asArray(
        asRecord(timedLyrics.timedLyricsData)?.lyricsLines ?? timedLyrics.lyricsData
      );
      if (syncedData.length > 0) {
        const lines: LyricsLine[] = syncedData
          .map((entry) => {
            const entryRecord = asRecord(entry);
            const cueRange = asRecord(entryRecord?.cueRange);
            const startMs =
              typeof cueRange?.startTimeMilliseconds === "string"
                ? Number(cueRange.startTimeMilliseconds)
                : typeof cueRange?.startTimeMilliseconds === "number"
                  ? cueRange.startTimeMilliseconds
                  : null;
            const text =
              typeof entryRecord?.lyricLine === "string"
                ? entryRecord.lyricLine
                : extractRunsText(entryRecord?.line);
            return { text, startMs };
          })
          .filter((line) => line.text.trim().length > 0);

        if (lines.length > 0) {
          return {
            lines,
            plainText: lines.map((line) => line.text).join("\n"),
            source: extractRunsText(timedLyrics.sourceMessage) || "YouTube Music",
            isSynced: true,
          };
        }
      }
    }

    const descriptionShelf = asRecord(sectionRecord.musicDescriptionShelfRenderer);
    if (descriptionShelf) {
      const plainText = extractRunsText(descriptionShelf.description);
      const source = extractRunsText(descriptionShelf.footer) || "YouTube Music";
      if (plainText.trim().length > 0) {
        const lines: LyricsLine[] = plainText.split(/\r?\n/).map((lineText) => ({
          text: lineText,
          startMs: null,
        }));
        return {
          lines,
          plainText,
          source,
          isSynced: false,
        };
      }
    }
  }

  return null;
}

function parseResponsiveListItem(
  itemNode: unknown,
  fallbackIdPrefix: string,
  itemIndex: number
): SearchResultItem | null {
  const wrapper = asRecord(itemNode);
  const renderer = asRecord(wrapper?.musicResponsiveListItemRenderer) ?? wrapper;
  if (!renderer) return null;

  const flexColumns = asArray(renderer.flexColumns);
  const firstCol = asRecord(asRecord(flexColumns[0])?.musicResponsiveListItemFlexColumnRenderer);
  const secondCol = asRecord(asRecord(flexColumns[1])?.musicResponsiveListItemFlexColumnRenderer);

  const title = extractRunsText(firstCol?.text);
  if (!title) return null;

  const subtitle = extractRunsText(secondCol?.text);
  const subtitleLower = subtitle.toLowerCase();

  const overlay = asRecord(renderer.overlay);
  const overlayPlay = asRecord(
    asRecord(overlay?.musicItemThumbnailOverlayRenderer)?.content
  )?.musicPlayButtonRenderer;
  const playNav = asRecord(overlayPlay)?.playNavigationEndpoint;
  const directNav = renderer.navigationEndpoint;
  const firstRunNav = extractFirstRunNavigation(firstCol?.text);

  const playWatch = extractWatchEndpoint(playNav);
  const directWatch = extractWatchEndpoint(directNav);
  const runWatch = extractWatchEndpoint(firstRunNav);
  const playlistItemData = asRecord(renderer.playlistItemData);
  const itemVideoId =
    typeof playlistItemData?.videoId === "string" ? playlistItemData.videoId : null;
  const setVideoId =
    typeof playlistItemData?.playlistSetVideoId === "string"
      ? playlistItemData.playlistSetVideoId
      : null;

  const videoId = playWatch.videoId ?? directWatch.videoId ?? runWatch.videoId ?? itemVideoId;
  const playlistId = playWatch.playlistId ?? directWatch.playlistId ?? runWatch.playlistId;
  const browseId = extractBrowseId(directNav) ?? extractBrowseId(firstRunNav);

  let kind: SearchResultItem["kind"] = "song";
  if (subtitleLower.includes("video")) kind = "video";
  else if (subtitleLower.includes("album")) kind = "album";
  else if (subtitleLower.includes("playlist")) kind = "playlist";
  else if (subtitleLower.includes("artist")) kind = "artist";

  const fixedColumns = asArray(renderer.fixedColumns);
  const firstFixed = asRecord(asRecord(fixedColumns[0])?.musicResponsiveListItemFixedColumnRenderer);
  const durationText = extractRunsText(firstFixed?.text);

  return {
    id: videoId ?? playlistId ?? browseId ?? `${fallbackIdPrefix}-${itemIndex}`,
    kind,
    videoId,
    playlistId,
    browseId,
    setVideoId,
    title,
    subtitle,
    artworkUrl: extractBestThumbnail(renderer.thumbnail),
    durationText,
  };
}

function classifySearchKind(
  subtitle: string,
  videoId: string | null,
  browseId: string | null
): SearchResultItem["kind"] {
  const subtitleLower = subtitle.toLowerCase();
  if (subtitleLower.includes("video")) return "video";
  if (subtitleLower.includes("album")) return "album";
  if (subtitleLower.includes("artist")) return "artist";
  if (subtitleLower.includes("playlist")) return "playlist";
  if (browseId?.startsWith("MPREb")) return "album";
  if (browseId?.startsWith("UC")) return "artist";
  return videoId ? "song" : "playlist";
}

function collectNestedSearchItems(
  node: unknown,
  results: SearchResultItem[],
  seenKeys: Set<string>,
  depth: number
): void {
  if (depth > 8 || !node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const entry of node) {
      collectNestedSearchItems(entry, results, seenKeys, depth + 1);
    }
    return;
  }

  const record = node as JsonRecord;
  if (record.musicResponsiveListItemRenderer) {
    const parsed = parseResponsiveListItem(record, "search-nested", results.length);
    if (parsed) {
      const dedupKey = parsed.videoId ?? parsed.playlistId ?? parsed.browseId ?? parsed.title.toLowerCase();
      if (!seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        results.push(parsed);
      }
    }
    return;
  }

  if (record.musicTwoRowItemRenderer) {
    const card = parseTwoRowItem(record, results.length);
    if (card) {
      const dedupKey = card.videoId ?? card.playlistId ?? card.browseId ?? card.title.toLowerCase();
      if (!seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        results.push({
          id: card.id,
          kind: classifySearchKind(card.subtitle, card.videoId, card.browseId),
          videoId: card.videoId,
          playlistId: card.playlistId,
          browseId: card.browseId,
          title: card.title,
          subtitle: card.subtitle,
          artworkUrl: card.artworkUrl,
          durationText: card.durationText ?? "",
        });
      }
    }
    return;
  }

  for (const [key, value] of Object.entries(record)) {
    if (key === "menu" || key === "thumbnail" || key === "trackingParams" || key === "badges") {
      continue;
    }
    if (value && typeof value === "object") {
      collectNestedSearchItems(value, results, seenKeys, depth + 1);
    }
  }
}

export function parseSearchPayload(payload: unknown): SearchResultItem[] {
  const root = asRecord(payload);
  if (!root) return [];

  const contents = asRecord(root.contents);
  const tabbedSearch = asRecord(contents?.tabbedSearchResultsRenderer);
  const tabs = asArray(tabbedSearch?.tabs);
  const selectedTab =
    tabs.find((entry) => Boolean(asRecord(asRecord(entry)?.tabRenderer)?.selected)) ?? tabs[0];
  const selectedTabRenderer = asRecord(asRecord(selectedTab)?.tabRenderer);
  const sectionList = asRecord(
    asRecord(selectedTabRenderer?.content)?.sectionListRenderer ?? contents?.sectionListRenderer
  );
  const sections = unwrapSectionEntries(asArray(sectionList?.contents));

  const results: SearchResultItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: SearchResultItem) => {
    const dedupKey = item.videoId ?? item.playlistId ?? item.browseId ?? item.title.toLowerCase();
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    results.push(item);
  };

  for (const section of sections) {
    const cardShelf = asRecord(section.musicCardShelfRenderer);
    if (cardShelf) {
      const title = extractRunsText(cardShelf.title);
      const subtitle = extractRunsText(cardShelf.subtitle);
      const titleNav = extractFirstRunNavigation(cardShelf.title);
      const buttons = asArray(cardShelf.buttons);
      const firstButton = asRecord(buttons[0]);
      const buttonNav =
        asRecord(firstButton?.buttonRenderer)?.command ??
        asRecord(firstButton?.musicPlayButtonRenderer)?.playNavigationEndpoint;
      const overlayNav = asRecord(
        asRecord(asRecord(cardShelf.thumbnailOverlay)?.musicItemThumbnailOverlayRenderer)?.content
      )?.musicPlayButtonRenderer;
      const playButtonNav = asRecord(overlayNav)?.playNavigationEndpoint;

      const onTapWatch = extractWatchEndpoint(cardShelf.onTap);
      const titleWatch = extractWatchEndpoint(titleNav);
      const buttonWatch = extractWatchEndpoint(buttonNav);
      const playWatch = extractWatchEndpoint(playButtonNav);

      const videoId =
        onTapWatch.videoId ?? playWatch.videoId ?? buttonWatch.videoId ?? titleWatch.videoId;
      const playlistId =
        onTapWatch.playlistId ??
        playWatch.playlistId ??
        buttonWatch.playlistId ??
        titleWatch.playlistId;
      const browseId =
        extractBrowseId(cardShelf.onTap) ??
        extractBrowseId(titleNav) ??
        extractBrowseId(buttonNav);

      if (title && (videoId || playlistId || browseId)) {
        pushUnique({
          id: `top-${videoId ?? playlistId ?? browseId ?? title}`,
          kind: classifySearchKind(subtitle, videoId, browseId),
          videoId,
          playlistId,
          browseId,
          title,
          subtitle: subtitle || "Top result",
          artworkUrl: extractBestThumbnail(cardShelf.thumbnail),
          durationText: "",
        });
      }

      const nestedContents = asArray(cardShelf.contents);
      nestedContents.forEach((rawItem, itemIndex) => {
        const parsed = parseResponsiveListItem(rawItem, "top-item", itemIndex);
        if (parsed) {
          pushUnique(parsed);
        }
      });
    }

    const musicShelf = asRecord(section.musicShelfRenderer);
    if (musicShelf) {
      const shelfItems = asArray(musicShelf.contents);
      shelfItems.forEach((rawItem, itemIndex) => {
        const parsed = parseResponsiveListItem(rawItem, "search", itemIndex);
        if (parsed) {
          pushUnique(parsed);
          return;
        }
        const card = parseTwoRowItem(rawItem, itemIndex);
        if (card) {
          pushUnique({
            id: card.id,
            kind: classifySearchKind(card.subtitle, card.videoId, card.browseId),
            videoId: card.videoId,
            playlistId: card.playlistId,
            browseId: card.browseId,
            title: card.title,
            subtitle: card.subtitle,
            artworkUrl: card.artworkUrl,
            durationText: card.durationText ?? "",
          });
        }
      });
    }

    const carouselShelf = asRecord(section.musicCarouselShelfRenderer);
    if (carouselShelf) {
      asArray(carouselShelf.contents).forEach((rawItem, itemIndex) => {
        const parsed = parseResponsiveListItem(rawItem, "search-carousel", itemIndex);
        if (parsed) {
          pushUnique(parsed);
          return;
        }
        const card = parseTwoRowItem(rawItem, itemIndex);
        if (card) {
          pushUnique({
            id: card.id,
            kind: classifySearchKind(card.subtitle, card.videoId, card.browseId),
            videoId: card.videoId,
            playlistId: card.playlistId,
            browseId: card.browseId,
            title: card.title,
            subtitle: card.subtitle,
            artworkUrl: card.artworkUrl,
            durationText: card.durationText ?? "",
          });
        }
      });
    }

    const grid = asRecord(section.gridRenderer);
    if (grid) {
      asArray(grid.items).forEach((rawItem, itemIndex) => {
        const card = parseTwoRowItem(rawItem, itemIndex);
        if (card) {
          pushUnique({
            id: card.id,
            kind: classifySearchKind(card.subtitle, card.videoId, card.browseId),
            videoId: card.videoId,
            playlistId: card.playlistId,
            browseId: card.browseId,
            title: card.title,
            subtitle: card.subtitle,
            artworkUrl: card.artworkUrl,
            durationText: card.durationText ?? "",
          });
        }
      });
    }
  }

  // Fallback recursive walk when YTM wraps search results in unexpected shelf containers
  if (results.length <= 1) {
    collectNestedSearchItems(sectionList ?? contents, results, seenKeys, 0);
  }

  return results;
}

export function parseSearchSuggestionsPayload(payload: unknown): string[] {
  const root = asRecord(payload);
  if (!root) return [];

  const contents = asArray(root.contents);
  const suggestions: string[] = [];
  const seen = new Set<string>();

  for (const section of contents) {
    const sectionRecord = asRecord(section);
    const suggestionSection = asRecord(sectionRecord?.searchSuggestionsSectionRenderer);
    if (!suggestionSection) continue;
    const entries = asArray(suggestionSection.contents);
    for (const entry of entries) {
      const entryRecord = asRecord(entry);
      const suggestionRenderer =
        asRecord(entryRecord?.searchSuggestionRenderer) ??
        asRecord(entryRecord?.historySuggestionRenderer);
      if (!suggestionRenderer) continue;
      const text = extractRunsText(suggestionRenderer.suggestion).trim();
      if (!text) continue;
      const normalized = text.toLowerCase();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      suggestions.push(text);
      if (suggestions.length >= 8) {
        return suggestions;
      }
    }
  }

  return suggestions;
}

function parseTwoRowItem(itemNode: unknown, itemIndex: number): BrowseCardItem | null {
  const wrapper = asRecord(itemNode);
  const twoRow = asRecord(wrapper?.musicTwoRowItemRenderer);
  if (!twoRow) return null;

  const title = extractRunsText(twoRow.title);
  if (!title) return null;

  const subtitle = extractRunsText(twoRow.subtitle);
  const titleNav = extractFirstRunNavigation(twoRow.title);
  const watchInfo = extractWatchEndpoint(twoRow.navigationEndpoint);
  const titleWatch = extractWatchEndpoint(titleNav);
  const browseId = extractBrowseId(twoRow.navigationEndpoint) ?? extractBrowseId(titleNav);
  const overlayPlay = asRecord(
    asRecord(asRecord(twoRow.thumbnailOverlay)?.musicItemThumbnailOverlayRenderer)?.content
  )?.musicPlayButtonRenderer;
  const overlayWatch = extractWatchEndpoint(asRecord(overlayPlay)?.playNavigationEndpoint);

  const videoId = watchInfo.videoId ?? overlayWatch.videoId ?? titleWatch.videoId;
  const playlistId = watchInfo.playlistId ?? overlayWatch.playlistId ?? titleWatch.playlistId;

  return {
    id: videoId ?? playlistId ?? browseId ?? `card-${itemIndex}-${title}`,
    title,
    subtitle,
    artworkUrl: extractBestThumbnail(twoRow.thumbnailRenderer),
    videoId,
    playlistId,
    browseId,
  };
}

function extractBrowseEndpoint(endpointNode: unknown): {
  browseId: string | null;
  params: string | null;
} {
  const record = asRecord(endpointNode);
  if (!record) return { browseId: null, params: null };
  const browseEndpoint = asRecord(record.browseEndpoint);
  if (!browseEndpoint) return { browseId: null, params: null };
  return {
    browseId: typeof browseEndpoint.browseId === "string" ? browseEndpoint.browseId : null,
    params: typeof browseEndpoint.params === "string" ? browseEndpoint.params : null,
  };
}

function extractContinuationToken(sectionList: JsonRecord | null): string | null {
  if (!sectionList) return null;
  const continuations = asArray(sectionList.continuations);
  for (const entry of continuations) {
    const entryRecord = asRecord(entry);
    const nextData = asRecord(entryRecord?.nextContinuationData);
    if (nextData && typeof nextData.continuation === "string" && nextData.continuation) {
      return nextData.continuation;
    }
    const reloadData = asRecord(entryRecord?.reloadContinuationData);
    if (reloadData && typeof reloadData.continuation === "string" && reloadData.continuation) {
      return reloadData.continuation;
    }
  }
  const contents = asArray(sectionList.contents);
  for (const entry of contents) {
    const contItem = asRecord(asRecord(entry)?.continuationItemRenderer);
    const contEndpoint = asRecord(contItem?.continuationEndpoint);
    const contCommand = asRecord(contEndpoint?.continuationCommand);
    if (contCommand && typeof contCommand.token === "string" && contCommand.token) {
      return contCommand.token;
    }
  }
  return null;
}

function extractHeaderChips(sectionList: JsonRecord | null): BrowseChip[] {
  const header = asRecord(sectionList?.header);
  const chipCloud = asRecord(header?.chipCloudRenderer);
  const rawChips = asArray(chipCloud?.chips);
  const chips: BrowseChip[] = [];

  for (const rawChip of rawChips) {
    const chipRenderer = asRecord(asRecord(rawChip)?.chipCloudChipRenderer);
    if (!chipRenderer) continue;
    const label = extractRunsText(chipRenderer.text).trim();
    if (!label) continue;
    const browseInfo = extractBrowseEndpoint(chipRenderer.navigationEndpoint);
    chips.push({
      label,
      browseId: browseInfo.browseId,
      params: browseInfo.params,
      isSelected: Boolean(chipRenderer.isSelected),
    });
  }
  return chips;
}

function parseBrowseSectionsList(rawSections: unknown[]): BrowseSection[] {
  const sections = unwrapSectionEntries(rawSections);
  const parsedSections: BrowseSection[] = [];

  for (const section of sections) {
    const carousel = asRecord(section.musicCarouselShelfRenderer);
    if (carousel) {
      const header = asRecord(
        asRecord(carousel.header)?.musicCarouselShelfBasicHeaderRenderer
      );
      const title = extractRunsText(header?.title) || "Mixes & Tracks";
      const strapline = extractRunsText(header?.strapline) || undefined;
      const avatarUrl = extractBestThumbnail(header?.thumbnail) || undefined;
      const moreButton = asRecord(
        asRecord(header?.moreContentButton)?.buttonRenderer
      );
      const moreLabel = extractRunsText(moreButton?.text) || undefined;
      const moreNav = moreButton?.navigationEndpoint;
      const moreBrowse = extractBrowseEndpoint(moreNav);
      const moreWatch = extractWatchEndpoint(moreNav);

      let twoRowCount = 0;
      let listItemCount = 0;
      const items: BrowseCardItem[] = [];
      asArray(carousel.contents).forEach((entry, entryIndex) => {
        const twoRow = parseTwoRowItem(entry, entryIndex);
        if (twoRow) {
          twoRowCount += 1;
          items.push(twoRow);
          return;
        }
        const responsive = parseResponsiveListItem(entry, "carousel", entryIndex);
        if (responsive) {
          listItemCount += 1;
          items.push({
            id: responsive.id,
            title: responsive.title,
            subtitle: responsive.subtitle,
            artworkUrl: responsive.artworkUrl,
            videoId: responsive.videoId,
            playlistId: responsive.playlistId,
            browseId: responsive.browseId,
            durationText: responsive.durationText || undefined,
          });
        }
      });
      if (items.length > 0) {
        parsedSections.push({
          title,
          strapline,
          avatarUrl,
          layout: listItemCount > twoRowCount ? "rows" : "carousel",
          moreBrowseId: moreBrowse.browseId,
          moreParams: moreBrowse.params,
          moreLabel,
          playAllVideoId: moreWatch.videoId,
          playAllPlaylistId: moreWatch.playlistId,
          items,
        });
      }
      continue;
    }

    const shelf = asRecord(section.musicShelfRenderer);
    if (shelf) {
      const title = extractRunsText(shelf.title) || "Tracks";
      const items: BrowseCardItem[] = [];
      asArray(shelf.contents).forEach((entry, entryIndex) => {
        const twoRow = parseTwoRowItem(entry, entryIndex);
        if (twoRow) {
          items.push(twoRow);
          return;
        }
        const responsive = parseResponsiveListItem(entry, "shelf", entryIndex);
        if (responsive) {
          items.push({
            id: responsive.id,
            title: responsive.title,
            subtitle: responsive.subtitle,
            artworkUrl: responsive.artworkUrl,
            videoId: responsive.videoId,
            playlistId: responsive.playlistId,
            browseId: responsive.browseId,
            durationText: responsive.durationText || undefined,
          });
        }
      });
      if (items.length > 0) {
        parsedSections.push({ title, layout: "list", items });
      }
      continue;
    }

    const playlistShelf = asRecord(section.musicPlaylistShelfRenderer);
    if (playlistShelf) {
      const items: BrowseCardItem[] = [];
      asArray(playlistShelf.contents).forEach((entry, entryIndex) => {
        const responsive = parseResponsiveListItem(entry, "playlist", entryIndex);
        if (responsive) {
          items.push({
            id: responsive.id,
            title: responsive.title,
            subtitle: responsive.subtitle,
            artworkUrl: responsive.artworkUrl,
            videoId: responsive.videoId,
            playlistId: responsive.playlistId,
            browseId: responsive.browseId,
            setVideoId: responsive.setVideoId,
            durationText: responsive.durationText || undefined,
          });
        }
      });
      if (items.length > 0) {
        parsedSections.push({ title: "Tracks", layout: "list", items });
      }
      continue;
    }

    const grid = asRecord(section.gridRenderer);
    if (grid) {
      const gridHeader = asRecord(asRecord(grid.header)?.gridHeaderRenderer);
      const title = extractRunsText(gridHeader?.title) || "Collection";
      const items: BrowseCardItem[] = [];
      asArray(grid.items).forEach((entry, entryIndex) => {
        const twoRow = parseTwoRowItem(entry, entryIndex);
        if (twoRow) {
          items.push(twoRow);
          return;
        }
        const responsive = parseResponsiveListItem(entry, "grid", entryIndex);
        if (responsive) {
          items.push({
            id: responsive.id,
            title: responsive.title,
            subtitle: responsive.subtitle,
            artworkUrl: responsive.artworkUrl,
            videoId: responsive.videoId,
            playlistId: responsive.playlistId,
            browseId: responsive.browseId,
            durationText: responsive.durationText || undefined,
          });
        }
      });
      if (items.length > 0) {
        parsedSections.push({ title, layout: "grid", items });
      }
    }
  }

  return parsedSections;
}

export interface ParsedBrowseResult {
  sections: BrowseSection[];
  chips: BrowseChip[];
  continuation: string | null;
}

export function parseHomeBrowsePayload(payload: unknown): ParsedBrowseResult {
  const root = asRecord(payload);
  if (!root) {
    return { sections: [], chips: [], continuation: null };
  }

  const contContents = asRecord(root.continuationContents);
  const contSectionList = asRecord(contContents?.sectionListContinuation);
  if (contSectionList) {
    return {
      sections: parseBrowseSectionsList(asArray(contSectionList.contents)),
      chips: [],
      continuation: extractContinuationToken(contSectionList),
    };
  }

  const contents = asRecord(root.contents);
  const singleColumn = asRecord(contents?.singleColumnBrowseResultsRenderer);
  const firstTab = asRecord(asRecord(asArray(singleColumn?.tabs)[0])?.tabRenderer);
  const sectionList = asRecord(
    asRecord(firstTab?.content)?.sectionListRenderer ?? contents?.sectionListRenderer
  );

  if (!sectionList) {
    return {
      sections: parseBrowsePayload(payload),
      chips: [],
      continuation: null,
    };
  }

  return {
    sections: parseBrowseSectionsList(asArray(sectionList.contents)),
    chips: extractHeaderChips(sectionList),
    continuation: extractContinuationToken(sectionList),
  };
}

export function parseBrowsePayload(payload: unknown): BrowseSection[] {
  const root = asRecord(payload);
  if (!root) return [];

  const contents = asRecord(root.contents);
  const allRawSections: unknown[] = [];

  const singleColumn = asRecord(contents?.singleColumnBrowseResultsRenderer);
  if (singleColumn) {
    const firstTab = asRecord(asRecord(asArray(singleColumn.tabs)[0])?.tabRenderer);
    const sectionList = asRecord(asRecord(firstTab?.content)?.sectionListRenderer);
    allRawSections.push(...asArray(sectionList?.contents));
  }

  const twoColumn = asRecord(contents?.twoColumnBrowseResultsRenderer);
  if (twoColumn) {
    const secondarySectionList = asRecord(
      asRecord(twoColumn.secondaryContents)?.sectionListRenderer
    );
    allRawSections.push(...asArray(secondarySectionList?.contents));

    const firstTab = asRecord(asRecord(asArray(twoColumn.tabs)[0])?.tabRenderer);
    const primarySectionList = asRecord(asRecord(firstTab?.content)?.sectionListRenderer);
    allRawSections.push(...asArray(primarySectionList?.contents));
  }

  const directSectionList = asRecord(contents?.sectionListRenderer);
  if (directSectionList) {
    allRawSections.push(...asArray(directSectionList.contents));
  }

  return parseBrowseSectionsList(allRawSections);
}

export interface BrowseDetailMeta {
  description: string;
  privacyStatus: "PUBLIC" | "UNLISTED" | "PRIVATE";
  isSubscribed: boolean | null;
  channelId: string | null;
  subscriberCountText: string | null;
  isSavedToLibrary: boolean | null;
  isArtistHeader: boolean;
  bannerUrl: string | null;
  shuffleVideoId: string | null;
  shufflePlaylistId: string | null;
  shuffleParams: string | null;
  radioVideoId: string | null;
  radioPlaylistId: string | null;
  radioParams: string | null;
}

function extractWatchCommand(endpointNode: unknown): {
  videoId: string | null;
  playlistId: string | null;
  params: string | null;
} {
  const record = asRecord(endpointNode);
  if (!record) return { videoId: null, playlistId: null, params: null };
  const watchEndpoint = asRecord(record.watchEndpoint);
  if (watchEndpoint) {
    return {
      videoId: typeof watchEndpoint.videoId === "string" ? watchEndpoint.videoId : null,
      playlistId: typeof watchEndpoint.playlistId === "string" ? watchEndpoint.playlistId : null,
      params: typeof watchEndpoint.params === "string" ? watchEndpoint.params : null,
    };
  }
  const watchPlaylist = asRecord(record.watchPlaylistEndpoint);
  if (watchPlaylist) {
    return {
      videoId: null,
      playlistId: typeof watchPlaylist.playlistId === "string" ? watchPlaylist.playlistId : null,
      params: typeof watchPlaylist.params === "string" ? watchPlaylist.params : null,
    };
  }
  return { videoId: null, playlistId: null, params: null };
}

export function parseBrowseDetailMeta(payload: unknown): BrowseDetailMeta {
  const root = asRecord(payload);
  const empty: BrowseDetailMeta = {
    description: "",
    privacyStatus: "PUBLIC",
    isSubscribed: null,
    channelId: null,
    subscriberCountText: null,
    isSavedToLibrary: null,
    isArtistHeader: false,
    bannerUrl: null,
    shuffleVideoId: null,
    shufflePlaylistId: null,
    shuffleParams: null,
    radioVideoId: null,
    radioPlaylistId: null,
    radioParams: null,
  };
  if (!root) return empty;

  const header = asRecord(root.header);
  const twoColumn = asRecord(asRecord(root.contents)?.twoColumnBrowseResultsRenderer);
  const primarySectionList = asRecord(
    asRecord(asRecord(asArray(twoColumn?.tabs)[0])?.tabRenderer)?.content
  )?.sectionListRenderer;
  const primaryFirst = asRecord(asArray(asRecord(primarySectionList)?.contents)[0]);

  const immersiveHeader = asRecord(header?.musicImmersiveHeaderRenderer);
  const responsiveHeader =
    asRecord(header?.musicDetailHeaderRenderer) ??
    asRecord(header?.musicEditablePlaylistDetailHeaderRenderer) ??
    asRecord(primaryFirst?.musicResponsiveHeaderRenderer) ??
    asRecord(primaryFirst?.musicEditablePlaylistDetailHeaderRenderer);
  const editableInner = asRecord(responsiveHeader?.header);
  const detailHeader =
    asRecord(editableInner?.musicResponsiveHeaderRenderer) ??
    asRecord(editableInner?.musicDetailHeaderRenderer) ??
    responsiveHeader;

  const description =
    extractRunsText(immersiveHeader?.description) ||
    extractRunsText(detailHeader?.description) ||
    extractRunsText(
      asRecord(asRecord(detailHeader?.description)?.musicDescriptionShelfRenderer)?.description
    );

  let privacyStatus: "PUBLIC" | "UNLISTED" | "PRIVATE" = "PUBLIC";
  const editHeader = asRecord(responsiveHeader?.editHeader);
  const privacyRaw = String(
    asRecord(editHeader?.musicPlaylistEditHeaderRenderer)?.privacy ??
      detailHeader?.privacy ??
      ""
  ).toUpperCase();
  if (privacyRaw === "PRIVATE") privacyStatus = "PRIVATE";
  else if (privacyRaw === "UNLISTED") privacyStatus = "UNLISTED";

  // Artist hero metadata (banner, subscribe count, shuffle, mix)
  let isSubscribed: boolean | null = null;
  let channelId: string | null = null;
  let subscriberCountText: string | null = null;
  const subButton = asRecord(
    asRecord(immersiveHeader?.subscriptionButton)?.subscribeButtonRenderer
  );
  if (subButton) {
    isSubscribed = Boolean(subButton.subscribed);
    if (typeof subButton.channelId === "string" && subButton.channelId) {
      channelId = subButton.channelId;
    }
    subscriberCountText =
      extractRunsText(subButton.shortSubscriberCountText) ||
      extractRunsText(subButton.longSubscriberCountText) ||
      null;
  }

  const bannerUrl =
    extractBestThumbnail(immersiveHeader?.thumbnail) ||
    extractBestThumbnail(detailHeader?.thumbnail) ||
    null;

  const playButtonNav = asRecord(
    asRecord(immersiveHeader?.playButton)?.buttonRenderer
  )?.navigationEndpoint;
  const shuffleCmd = extractWatchCommand(playButtonNav);

  const radioButtonNav = asRecord(
    asRecord(immersiveHeader?.startRadioButton)?.buttonRenderer
  )?.navigationEndpoint;
  const radioCmd = extractWatchCommand(radioButtonNav);

  // Album/playlist library save state
  let isSavedToLibrary: boolean | null = null;
  const buttons = asArray(detailHeader?.buttons);
  for (const rawButton of buttons) {
    const buttonRecord = asRecord(rawButton);
    const playButtons = asArray(asRecord(buttonRecord?.musicPlayButtonRenderer)?.buttons);
    const candidates = [buttonRecord, ...playButtons.map((entry) => asRecord(entry))];
    for (const candidate of candidates) {
      const toggle = asRecord(candidate?.toggleButtonRenderer);
      if (toggle) {
        const defaultService = asRecord(toggle.defaultServiceEndpoint);
        if (defaultService?.likeEndpoint) {
          isSavedToLibrary = Boolean(toggle.isToggled);
        }
      }
    }
  }

  return {
    description,
    privacyStatus,
    isSubscribed,
    channelId,
    subscriberCountText,
    isSavedToLibrary,
    isArtistHeader: Boolean(immersiveHeader),
    bannerUrl,
    shuffleVideoId: shuffleCmd.videoId,
    shufflePlaylistId: shuffleCmd.playlistId,
    shuffleParams: shuffleCmd.params,
    radioVideoId: radioCmd.videoId,
    radioPlaylistId: radioCmd.playlistId,
    radioParams: radioCmd.params,
  };
}
