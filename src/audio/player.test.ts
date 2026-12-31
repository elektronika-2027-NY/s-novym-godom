import { beforeEach, describe, expect, it } from "vitest";
import { PiezoAudio } from "./piezo";
import { MUSIC_TRACKS, trackSrc } from "./musicLibrary";

interface Started { src: string; offset: number; loop: boolean; stopped: boolean }

class FakeParam {
  value = 1;
  setValueAtTime(v: number): void { this.value = v; }
  linearRampToValueAtTime(v: number): void { this.value = v; }
  setTargetAtTime(v: number): void { this.value = v; }
  cancelScheduledValues(): void {}
}

const started: Started[] = [];
const fetched: string[] = [];
let clock = 0;
const gates = new Map<string, () => void>();
const held = new Set<string>();

class FakeCtx {
  state = "running";
  destination = {};
  get currentTime(): number { return clock; }
  createGain() { return { gain: new FakeParam(), connect() {}, disconnect() {} }; }
  createBufferSource() {
    const node = {
      buffer: null as null | { tag: string; duration: number },
      loop: false,
      onended: null as null | (() => void),
      connect() {},
      disconnect() {},
      start(_when: number, offset = 0) {
        started.push({ src: node.buffer!.tag, offset, loop: node.loop, stopped: false });
        node.rec = started[started.length - 1]!;
      },
      stop() { if (node.rec) node.rec.stopped = true; },
      rec: null as null | Started,
    };
    return node;
  }
  async decodeAudioData(data: ArrayBuffer) {
    const tag = new TextDecoder().decode(data);
    return { tag, duration: 30 };
  }
  async resume() {}
  async suspend() {}
}

function installGlobals(): void {
  (globalThis as Record<string, unknown>).window = globalThis;
  (globalThis as Record<string, unknown>).AudioContext = FakeCtx;
  (globalThis as Record<string, unknown>).fetch = async (url: string) => {
    fetched.push(url);
    if (held.has(url)) {
      await new Promise<void>((resolve) => gates.set(url, resolve));
    }
    return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(url).buffer };
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const fetched8bit = (index: number) => `${trackSrc(index, "8bit")}?v=2`;

describe("paired music player", () => {
  beforeEach(() => {
    started.length = 0;
    fetched.length = 0;
    gates.clear();
    held.clear();
    clock = 0;
    installGlobals();
  });

  it("loads only the current track lazily and plays it looped via Web Audio", async () => {
    const a = new PiezoAudio();
    await a.unlock();
    expect(fetched).toEqual([fetched8bit(0)]);
    expect(started).toHaveLength(1);
    expect(started[0]!.loop).toBe(true);
    expect(a.cachedKeys).toEqual([`8bit/${MUSIC_TRACKS[0]!.id}`]);
  });

  it("switches style on the fly from the same position with the paired buffer", async () => {
    const a = new PiezoAudio();
    await a.unlock();
    clock = 12.5;
    await a.toggleStyle();
    expect(a.currentStyle).toBe("retro");
    expect(started).toHaveLength(2);
    expect(started[1]!.src).toBe(trackSrc(0, "retro"));
    expect(started[1]!.offset).toBeCloseTo(12.5, 6);
    expect(started[1]!.loop).toBe(true);
    clock = 40; // 12.5 + 27.5 = 40 → wraps to 10
    await a.toggleStyle();
    expect(a.currentStyle).toBe("8bit");
    expect(started[2]!.src).toBe(fetched8bit(0));
    expect(started[2]!.offset).toBeCloseTo(10, 6);
  });

  it("random keeps the current style", async () => {
    const a = new PiezoAudio();
    await a.unlock();
    await a.setStyle("retro");
    const next = await a.randomTrack(() => 0.5);
    expect(next).not.toBe(0);
    expect(a.currentStyle).toBe("retro");
    expect(started[started.length - 1]!.src).toBe(trackSrc(next, "retro"));
  });

  it("drops stale loads when tracks are switched quickly (never two tracks at once)", async () => {
    const a = new PiezoAudio();
    await a.unlock();
    held.add(fetched8bit(3));
    const slow = a.setTrack(3);
    await tick();
    await a.setTrack(7);
    gates.get(fetched8bit(3))!();
    await slow;
    await tick();
    const live = started.filter((s) => !s.stopped);
    expect(live).toHaveLength(1);
    expect(live[0]!.src).toBe(fetched8bit(7));
    expect(a.currentTrack).toBe(7);
  });
});
