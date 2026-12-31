import { loadCustomization, type LocalCustomization } from "./storage";
import { formatGreeting, loadLang } from "../i18n";

export interface FriendRecord {
  name: string;
  title?: string;
  face: string;
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
}

export interface FriendsRegistry {
  friends: Record<string, FriendRecord>;
}

export interface ResolvedProfile {
  id: string;
  source: "default" | "friend" | "params" | "local";
  giftMode: boolean;
  name: string;
  title: string;
  faceUrl: string | null;
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotation?: number;
}


export async function resolveProfile(search = window.location.search, hash = window.location.hash): Promise<ResolvedProfile> {
  const params = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const friendSlug = sanitizeSlug(params.get("friend") ?? "");
  const registry = friendSlug ? await loadRegistry() : { friends: {} };

  if (friendSlug && registry.friends[friendSlug]) {
    const friend = registry.friends[friendSlug]!;
    return {
      id: friendSlug,
      source: "friend",
      giftMode: true,
      name: friend.name || friendSlug,
      title: sanitizeTitle(params.get("title") ?? friend.title ?? formatGreeting("", loadLang())),
      faceUrl: resolveFaceUrl(friend.face, friendSlug),
      zoom: num(params.get("zoom"), friend.zoom ?? 1),
      offsetX: num(params.get("x") ?? params.get("offsetX"), friend.offsetX ?? 0),
      offsetY: num(params.get("y") ?? params.get("offsetY"), friend.offsetY ?? 0),
    };
  }

  const faceParam = params.get("face") ?? hashParams.get("face") ?? hashParams.get("f");
  if (faceParam && isSafeFaceUrl(faceParam)) {
    return {
      id: "link",
      source: "params",
      giftMode: true,
      name: params.get("name") ?? "",
      title: sanitizeTitle(params.get("title") ?? hashParams.get("title") ?? formatGreeting("", loadLang())),
      faceUrl: faceParam,
      zoom: num(params.get("zoom") ?? hashParams.get("zoom"), 1),
      offsetX: num(params.get("x") ?? hashParams.get("x"), 0),
      offsetY: num(params.get("y") ?? hashParams.get("y"), 0),
    };
  }

  const local = loadCustomization();
  if (local && (local.faceDataUrl || local.name)) {
    return fromLocal(local);
  }

  return defaultProfile(params.get("title"));
}

export function defaultProfile(title?: string | null): ResolvedProfile {
  return {
    id: "default",
    source: "default",
    giftMode: false,
    name: "",
    title: sanitizeTitle(title ?? formatGreeting("", loadLang())),
    faceUrl: null,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
  };
}

export function fromLocal(local: LocalCustomization): ResolvedProfile {
  return {
    id: local.slug ? sanitizeSlug(local.slug) || "local" : "local",
    source: "local",
    giftMode: false,
    name: local.name,
    title: sanitizeTitle(local.title || formatGreeting("", loadLang())),
    faceUrl: local.faceDataUrl,
    zoom: local.zoom,
    offsetX: local.offsetX,
    offsetY: local.offsetY,
    rotation: local.rotation ?? 0,
  };
}

export async function loadRegistry(): Promise<FriendsRegistry> {
  try {
    const response = await fetch("./friends/friends.json", { cache: "no-cache" });
    if (!response.ok) return { friends: {} };
    const data = (await response.json()) as FriendsRegistry;
    if (!data || typeof data.friends !== "object" || !data.friends) return { friends: {} };
    return data;
  } catch {
    return { friends: {} };
  }
}

export function resolveFaceUrl(face: string, slug: string): string | null {
  if (!face) return `./friends/${slug}.png`;
  if (isSafeFaceUrl(face)) {
    if (/^https?:\/\//i.test(face) || face.startsWith("data:image/") || face.startsWith("./") || face.startsWith("/")) {
      return face;
    }
    return `./friends/${face.replace(/^\.?\/*friends\//, "")}`;
  }
  return null;
}

export function isSafeFaceUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("data:image/")) return /^data:image\/(png|jpeg|jpg|webp|gif);/i.test(trimmed);
  if (trimmed.startsWith("blob:")) return true;
  if (trimmed.startsWith("./") || trimmed.startsWith("/") || trimmed.startsWith("friends/")) return true;
  try {
    const parsed = new URL(trimmed, window.location.href);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function sanitizeTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim().slice(0, 42) || formatGreeting("", loadLang());
}

export function sanitizeSlug(slug: string): string {
  return slug.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
}

export function buildFriendShareUrl(slug: string): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("friend", sanitizeSlug(slug));
  return url.toString();
}

export function buildDirectShareUrl(profile: {
  faceUrl: string;
  title: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
}): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  const compact = profile.faceUrl.startsWith("data:image/");
  if (compact) {
    const hash = new URLSearchParams();
    hash.set("face", profile.faceUrl);
    hash.set("title", profile.title);
    hash.set("zoom", profile.zoom.toFixed(2));
    hash.set("x", String(Math.round(profile.offsetX)));
    hash.set("y", String(Math.round(profile.offsetY)));
    url.hash = hash.toString();
  } else {
    url.searchParams.set("face", profile.faceUrl);
    url.searchParams.set("title", profile.title);
    url.searchParams.set("zoom", profile.zoom.toFixed(2));
    url.searchParams.set("x", String(Math.round(profile.offsetX)));
    url.searchParams.set("y", String(Math.round(profile.offsetY)));
  }
  return url.toString();
}

export function friendJsonEntry(slug: string, record: FriendRecord): string {
  const clean = sanitizeSlug(slug) || "friend";
  const body = {
    name: record.name,
    title: record.title || formatGreeting("", loadLang()),
    face: record.face || `${clean}.png`,
    zoom: Number((record.zoom ?? 1).toFixed(2)),
    offsetX: Math.round(record.offsetX ?? 0),
    offsetY: Math.round(record.offsetY ?? 0),
  };
  return `"${clean}": ${JSON.stringify(body, null, 2).replace(/\n/g, "\n  ")}`;
}

function num(value: string | null, fallback: number): number {
  if (value == null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
