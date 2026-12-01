// Kieu dung chung cho ban do Leaflet (WebView tren app, iframe tren web).

/** 1 trận đã được ghim trên bản đồ chung. */
export interface MapBattleMarker {
  id: string;
  title: string;
  yearLabel: string;
  imageUrl?: string;
  lat: number;
  lng: number;
  /** Số "1" trên ảnh trận khi trận đang chọn diễn ra ở nhiều nơi (ghim này là nơi thứ nhất). */
  badge?: number;
}

/** Nơi thứ 2, 3… của trận đang chọn (trận diễn ra ở nhiều nơi): chấm đánh số kèm tên. */
export interface MapSiteMarker {
  id: string;
  /** Số thứ tự của nơi này trong trận (bắt đầu từ 1). */
  index: number;
  label: string;
  lat: number;
  lng: number;
}

/** 1 ghi chú học tập (ghim USER) của người xem. */
export interface MapNoteMarker {
  id: string;
  lat: number;
  lng: number;
}

export interface HistoricalLeafletMapHandle {
  /** `cover`: phần chiều cao bản đồ bị che từ dưới lên (0–1), để điểm đến không nằm sau bảng thông tin. */
  flyTo: (lat: number, lng: number, zoom: number, cover?: number) => void;
  focusPoint: (lat: number, lng: number, cover?: number) => void;
  /** Khung camera vừa đủ mọi điểm (các nơi của 1 trận), phía trên phần bảng thông tin che. */
  frame: (points: { lat: number; lng: number }[], cover?: number) => void;
  resetView: () => void;
}

export interface HistoricalLeafletMapProps {
  battles: MapBattleMarker[];
  notes: MapNoteMarker[];
  /** Các nơi khác của trận đang chọn (rỗng nếu trận chỉ có 1 nơi). */
  sites?: MapSiteMarker[];
  /** Nơi đang chọn trong `sites`. */
  selectedSiteId?: string | null;
  onSelectSite?: (id: string) => void;
  selectedBattleId: string | null;
  selectedNoteId: string | null;
  /** Vị trí ghi chú đang soạn (chưa lưu). */
  draft: { lat: number; lng: number } | null;
  /** Đang chọn vị trí: chạm marker không chọn trận, chỉ chạm nền bản đồ. */
  placing: boolean;
  onSelectBattle: (id: string) => void;
  onSelectNote: (id: string) => void;
  onMapPress: (coords: { latitude: number; longitude: number }) => void;
}

export type PageMessage =
  | { type: 'ready' }
  | { type: 'battle'; id: string }
  | { type: 'note'; id: string }
  | { type: 'site'; id: string }
  | { type: 'mapClick'; lat: number; lng: number };
