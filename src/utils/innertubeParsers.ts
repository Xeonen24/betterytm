import type {
  BrowseCardItem,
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

function extractBestThumbnail(thumbnailNode: unknown): string {
  const root = asRecord(thumbnailNode);
  if (!root) return "";
  const musicThumb = asRecord(root.musicThumbnailRenderer);
  const thumbSource = musicThumb ? asRecord(musicThumb.thumbnail) : root;
  const thumbnails = asArray(thumbSource?.thumbnails);
  if (thumbnails.length === 0) return "";
  const lastThumb = asRecord(thumbnails[thumbnails.length - 1]);
  return lastThumb && typeof lastThumb.url === "string" ? lastThumb.url : "";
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

export interface ParsedNextResult {
  queueItems: QueueItem[];
  lyricsBrowseId: string | null;
  relatedBrowseId: string | null;
}

export function parseNextPayload(payload: unknown): ParsedNextResult {
  const root = asRecord(payload);
  if (!root) {
    return { queueItems: [], lyricsBrowseId: null, relatedBrowseId: null };
  }

  const contents = asRecord(root.contents);
  const watchRenderer = asRecord(contents?.singleColumnMusicWatchNextResultsRenderer);
  const tabbed = asRecord(watchRenderer?.tabbedRenderer);
  const watchNextTabbed = asRecord(tabbed?.watchNextTabbedResultsRenderer);
  const tabs = asArray(watchNextTabbed?.tabs);

  const queueItems: QueueItem[] = [];
  let lyricsBrowseId: string | null = null;
  let relatedBrowseId: string | null = null;

  for (const rawTab of tabs) {
    const tabWrapper = asRecord(rawTab);
    const tabRenderer = asRecord(tabWrapper?.tabRenderer);
    if (!tabRenderer) continue;

    const browseId = extractBrowseId(tabRenderer.endpoint);
    const tabTitle = typeof tabRenderer.title === "string" ? tabRenderer.title.toLowerCase() : "";
    if (browseId && (browseId.startsWith("MPLYt") || tabTitle.includes("lyric"))) {
      lyricsBrowseId = browseId;
    } else if (browseId && tabTitle.includes("related")) {
      relatedBrowseId = browseId;
    }

    const tabContent = asRecord(tabRenderer.content);
    const musicQueue = asRecord(tabContent?.musicQueueRenderer);
    const queueContent = asRecord(musicQueue?.content);
    const playlistPanel = asRecord(queueContent?.playlistPanelRenderer);
    const panelItems = asArray(playlistPanel?.contents);

    panelItems.forEach((rawItem, itemIndex) => {
      const itemRecord = asRecord(rawItem);
      const panelVideo =
        asRecord(itemRecord?.playlistPanelVideoRenderer) ??
        asRecord(asRecord(itemRecord?.playlistPanelVideoWrapperRenderer)?.primaryRenderer &&
          asRecord(asRecord(itemRecord?.playlistPanelVideoWrapperRenderer)?.primaryRenderer)
            ?.playlistPanelVideoRenderer);

      if (!panelVideo) return;

      const navigation = extractWatchEndpoint(panelVideo.navigationEndpoint);
      const videoId =
        typeof panelVideo.videoId === "string"
          ? panelVideo.videoId
          : navigation.videoId ?? "";

      if (!videoId) return;

      queueItems.push({
        videoId,
        playlistId: navigation.playlistId,
        title: extractRunsText(panelVideo.title) || "Unknown Track",
        artist: extractRunsText(panelVideo.longBylineText) || extractRunsText(panelVideo.shortBylineText),
        durationText: extractRunsText(panelVideo.lengthText),
        artworkUrl: extractBestThumbnail(panelVideo.thumbnail),
        selected: Boolean(panelVideo.selected),
        index: itemIndex,
      });
    });
  }

  return { queueItems, lyricsBrowseId, relatedBrowseId };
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

  const watchInfo = extractWatchEndpoint(playNav ?? directNav);
  const browseId = extractBrowseId(directNav);

  let kind: SearchResultItem["kind"] = "song";
  if (subtitleLower.includes("video")) kind = "video";
  else if (subtitleLower.includes("album")) kind = "album";
  else if (subtitleLower.includes("playlist")) kind = "playlist";
  else if (subtitleLower.includes("artist")) kind = "artist";

  const fixedColumns = asArray(renderer.fixedColumns);
  const firstFixed = asRecord(asRecord(fixedColumns[0])?.musicResponsiveListItemFixedColumnRenderer);
  const durationText = extractRunsText(firstFixed?.text);

  return {
    id: watchInfo.videoId ?? browseId ?? `${fallbackIdPrefix}-${itemIndex}`,
    kind,
    videoId: watchInfo.videoId,
    playlistId: watchInfo.playlistId,
    browseId,
    title,
    subtitle,
    artworkUrl: extractBestThumbnail(renderer.thumbnail),
    durationText,
  };
}

export function parseSearchPayload(payload: unknown): SearchResultItem[] {
  const root = asRecord(payload);
  if (!root) return [];

  const contents = asRecord(root.contents);
  const tabbedSearch = asRecord(contents?.tabbedSearchResultsRenderer);
  const tabs = asArray(tabbedSearch?.tabs);
  const firstTab = asRecord(asRecord(tabs[0])?.tabRenderer);
  const sectionList = asRecord(asRecord(firstTab?.content)?.sectionListRenderer);
  const sections = asArray(sectionList?.contents);

  const results: SearchResultItem[] = [];

  for (const rawSection of sections) {
    const section = asRecord(rawSection);
    if (!section) continue;

    const cardShelf = asRecord(section.musicCardShelfRenderer);
    if (cardShelf) {
      const title = extractRunsText(cardShelf.title);
      const subtitle = extractRunsText(cardShelf.subtitle);
      const onTap = cardShelf.onTap;
      const watchInfo = extractWatchEndpoint(onTap);
      const browseId = extractBrowseId(onTap);
      if (title && (watchInfo.videoId || watchInfo.playlistId || browseId)) {
        results.push({
          id: `top-${watchInfo.videoId ?? browseId ?? title}`,
          kind: watchInfo.videoId ? "song" : "playlist",
          videoId: watchInfo.videoId,
          playlistId: watchInfo.playlistId,
          browseId,
          title,
          subtitle: subtitle || "Top result",
          artworkUrl: extractBestThumbnail(cardShelf.thumbnail),
          durationText: "",
        });
      }
    }

    const musicShelf = asRecord(section.musicShelfRenderer);
    if (musicShelf) {
      const shelfItems = asArray(musicShelf.contents);
      shelfItems.forEach((rawItem, itemIndex) => {
        const parsed = parseResponsiveListItem(rawItem, "search", itemIndex);
        if (parsed) {
          results.push(parsed);
        }
      });
    }
  }

  return results;
}

function parseTwoRowItem(itemNode: unknown, itemIndex: number): BrowseCardItem | null {
  const wrapper = asRecord(itemNode);
  const twoRow = asRecord(wrapper?.musicTwoRowItemRenderer);
  if (!twoRow) return null;

  const title = extractRunsText(twoRow.title);
  if (!title) return null;

  const subtitle = extractRunsText(twoRow.subtitle);
  const watchInfo = extractWatchEndpoint(twoRow.navigationEndpoint);
  const browseId = extractBrowseId(twoRow.navigationEndpoint);
  const overlayPlay = asRecord(
    asRecord(asRecord(twoRow.thumbnailOverlay)?.musicItemThumbnailOverlayRenderer)?.content
  )?.musicPlayButtonRenderer;
  const overlayWatch = extractWatchEndpoint(asRecord(overlayPlay)?.playNavigationEndpoint);

  const videoId = watchInfo.videoId ?? overlayWatch.videoId;
  const playlistId = watchInfo.playlistId ?? overlayWatch.playlistId;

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

export function parseBrowsePayload(payload: unknown): BrowseSection[] {
  const root = asRecord(payload);
  if (!root) return [];

  const contents = asRecord(root.contents);
  const singleColumn = asRecord(contents?.singleColumnBrowseResultsRenderer);
  const tabs = asArray(singleColumn?.tabs);
  const firstTab = asRecord(asRecord(tabs[0])?.tabRenderer);
  const tabContent = asRecord(firstTab?.content);
  const sectionList = asRecord(tabContent?.sectionListRenderer ?? contents?.sectionListRenderer);
  const rawSections = asArray(sectionList?.contents);

  const sections: BrowseSection[] = [];

  for (const rawSection of rawSections) {
    const section = asRecord(rawSection);
    if (!section) continue;

    const carousel = asRecord(section.musicCarouselShelfRenderer);
    if (carousel) {
      const header = asRecord(
        asRecord(carousel.header)?.musicCarouselShelfBasicHeaderRenderer
      );
      const title = extractRunsText(header?.title) || "Mixes & Tracks";
      const items: BrowseCardItem[] = [];
      asArray(carousel.contents).forEach((entry, entryIndex) => {
        const twoRow = parseTwoRowItem(entry, entryIndex);
        if (twoRow) {
          items.push(twoRow);
          return;
        }
        const responsive = parseResponsiveListItem(entry, "carousel", entryIndex);
        if (responsive) {
          items.push({
            id: responsive.id,
            title: responsive.title,
            subtitle: responsive.subtitle,
            artworkUrl: responsive.artworkUrl,
            videoId: responsive.videoId,
            playlistId: responsive.playlistId,
            browseId: responsive.browseId,
          });
        }
      });
      if (items.length > 0) {
        sections.push({ title, items });
      }
      continue;
    }

    const shelf = asRecord(section.musicShelfRenderer);
    if (shelf) {
      const title = extractRunsText(shelf.title) || "Tracks";
      const items: BrowseCardItem[] = [];
      asArray(shelf.contents).forEach((entry, entryIndex) => {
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
          });
        }
      });
      if (items.length > 0) {
        sections.push({ title, items });
      }
      continue;
    }

    const grid = asRecord(section.gridRenderer);
    if (grid) {
      const items: BrowseCardItem[] = [];
      asArray(grid.items).forEach((entry, entryIndex) => {
        const twoRow = parseTwoRowItem(entry, entryIndex);
        if (twoRow) {
          items.push(twoRow);
        }
      });
      if (items.length > 0) {
        sections.push({ title: "Library Collection", items });
      }
    }
  }

  return sections;
}
