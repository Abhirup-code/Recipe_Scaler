import { readJson, writeJson } from "@/lib/storage";
import { createStore } from "@/lib/store";

describe("safe storage", () => {
  it("round-trips JSON", () => {
    writeJson("k", { a: 1 });
    expect(readJson("k", null)).toEqual({ a: 1 });
  });

  it("falls back on missing or corrupt data", () => {
    expect(readJson("missing", [])).toEqual([]);
    window.localStorage.setItem("bad", "{not json");
    expect(readJson("bad", "fallback")).toBe("fallback");
  });

  it("does not throw when storage is blocked", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => writeJson("k", 1)).not.toThrow();
    spy.mockRestore();
  });
});

describe("a save that storage refuses", () => {
  it("reports false instead of looking like a success", () => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("QuotaExceededError", "QuotaExceededError");
    };
    try {
      expect(writeJson("probe:refused", { a: 1 })).toBe(false);
    } finally {
      Storage.prototype.setItem = setItem;
    }
  });

  it("reports true when it worked", () => {
    expect(writeJson("probe:ok", { a: 1 })).toBe(true);
    expect(readJson("probe:ok", null)).toEqual({ a: 1 });
  });
})

describe("a store when localStorage refuses the write", () => {
  // set() promised "the value is live but not saved". It was live in neither sense: getSnapshot
  // re-read the unchanged raw text and handed back the value the caller had just replaced, so
  // the change snapped back on the next render. In a private window that is every change.
  const refuseWrites = () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("QuotaExceededError", "QuotaExceededError");
    };
    return () => {
      Storage.prototype.setItem = real;
    };
  };

  beforeEach(() => window.localStorage.clear());

  it("says it did not save", () => {
    const store = createStore<string[]>("test:refused", []);
    const restore = refuseWrites();
    expect(store.set(["a"])).toBe(false);
    restore();
  });

  it("keeps the value for the rest of the session", () => {
    const store = createStore<string[]>("test:refused", []);
    const restore = refuseWrites();
    store.set(["a", "b"]);
    expect(store.getSnapshot()).toEqual(["a", "b"]);
    store.set(["a", "b", "c"]);
    expect(store.getSnapshot()).toEqual(["a", "b", "c"]);
    restore();
  });

  it("does not lose an earlier saved value when a later write is refused", () => {
    const store = createStore<string[]>("test:refused", []);
    expect(store.set(["saved"])).toBe(true);
    const restore = refuseWrites();
    store.set(["saved", "unsaved"]);
    expect(store.getSnapshot()).toEqual(["saved", "unsaved"]);
    restore();
    expect(window.localStorage.getItem("test:refused")).toBe(JSON.stringify(["saved"]));
  });

  it("still lets another tab's change win", () => {
    const store = createStore<string[]>("test:refused", []);
    const restore = refuseWrites();
    store.set(["mine"]);
    expect(store.getSnapshot()).toEqual(["mine"]);
    restore();
    window.localStorage.setItem("test:refused", JSON.stringify(["theirs"]));
    expect(store.getSnapshot()).toEqual(["theirs"]);
  });

  it("notifies subscribers either way, so the screen shows what the user did", () => {
    const store = createStore<string[]>("test:refused", []);
    let calls = 0;
    const stop = store.subscribe(() => (calls += 1));
    const restore = refuseWrites();
    store.set(["a"]);
    restore();
    stop();
    expect(calls).toBe(1);
  });
});
