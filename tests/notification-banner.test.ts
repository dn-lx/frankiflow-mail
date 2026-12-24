import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bannerKind,
  dismissBanner,
  isBannerDismissed,
} from "../src/lib/notification-banner.ts";

const fresh = { dismissed: false, tried: false };

describe("bannerKind", () => {
  it("offers the button while notifications are off", () => {
    assert.equal(bannerKind("off", fresh), "enable");
    assert.equal(
      bannerKind("off", { dismissed: false, tried: true }),
      "enable",
    );
  });
  it("explains the Home Screen step on iPhone and iPad", () => {
    assert.equal(bannerKind("install", fresh), "install");
  });
  it("is hidden while loading, when on and when unsupported", () => {
    for (const state of [null, "on", "unsupported"] as const)
      assert.equal(bannerKind(state, fresh), null);
  });
  it("shows the blocked help only right after the user tried here", () => {
    assert.equal(bannerKind("denied", fresh), null);
    assert.equal(
      bannerKind("denied", { dismissed: false, tried: true }),
      "denied",
    );
  });
  it("stays hidden once dismissed", () => {
    for (const state of ["off", "install", "denied"] as const) {
      assert.equal(bannerKind(state, { dismissed: true, tried: true }), null);
    }
  });
});

describe("banner dismissal", () => {
  it("is remembered per user", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
    assert.equal(isBannerDismissed(storage, "user-1"), false);
    dismissBanner(storage, "user-1");
    assert.equal(isBannerDismissed(storage, "user-1"), true);
    assert.equal(isBannerDismissed(storage, "user-2"), false);
  });
  it("survives blocked or missing storage", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
    assert.equal(isBannerDismissed(storage, "user-1"), false);
    assert.doesNotThrow(() => dismissBanner(storage, "user-1"));
    assert.equal(isBannerDismissed(null, "user-1"), false);
    assert.doesNotThrow(() => dismissBanner(null, "user-1"));
  });
});
