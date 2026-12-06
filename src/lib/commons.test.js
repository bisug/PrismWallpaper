import { describe, expect, test } from "bun:test";
import {
  cleanAuthor,
  cleanTitle,
  isBadTitle,
  licenceNote,
  normalizePage,
  scoreTitle,
} from "./commons.js";
import { snapWidth, thumbForWidth } from "./wallpapers.js";

const page = (over = {}) => ({
  pageid: 42,
  title: "File:Mountain Lake at Dawn.jpg",
  imageinfo: [
    {
      mime: "image/jpeg",
      width: 3000,
      height: 2000,
      thumburl:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Mountain_Lake_at_Dawn.jpg/1280px-Mountain_Lake_at_Dawn.jpg",
      descriptionurl: "https://commons.wikimedia.org/wiki/File:Mountain_Lake_at_Dawn.jpg",
      extmetadata: {
        Artist: { value: '<a href="#">Jane Doe</a>' },
        LicenseShortName: { value: "CC BY 4.0" },
        LicenseUrl: { value: "https://creativecommons.org/licenses/by/4.0/" },
      },
    },
  ],
  ...over,
});

describe("title cleaning", () => {
  test("cleanTitle strips File:, extension and underscores", () => {
    expect(cleanTitle("File:Mountain_Lake_at_Dawn.jpg")).toBe("Mountain Lake at Dawn");
  });
  test("cleanAuthor strips HTML and parenthesised URLs", () => {
    expect(cleanAuthor("<b>Jane Doe</b> (https://example.org)")).toBe("Jane Doe");
  });
  test("isBadTitle matches whole tokens only", () => {
    expect(isBadTitle("File:Maple_Lake.jpg")).toBe(false);
    expect(isBadTitle("File:Scandinavia_Fjord.jpg")).toBe(false);
    expect(isBadTitle("File:Silicon_Valley.jpg")).toBe(false);
    expect(isBadTitle("File:Oil_Painting_Lake.jpg")).toBe(true);
  });
  test("scoreTitle penalises file-code titles", () => {
    expect(scoreTitle("A".repeat(70))).toBeGreaterThan(scoreTitle("Mountain Lake"));
  });
});

describe("normalizePage", () => {
  test("accepts a free-licensed landscape", () => {
    const w = normalizePage(page(), "nature");
    expect(w?.title).toBe("Mountain Lake at Dawn");
    expect(w?.author).toBe("Jane Doe");
    expect(w?.license).toBe("CC BY 4.0");
  });
  test("rejects unknown licence", () => {
    const p = page();
    p.imageinfo[0].extmetadata.LicenseShortName = { value: "All rights reserved" };
    expect(normalizePage(p, "nature")).toBeNull();
  });
  test("rejects missing licence", () => {
    const p = page();
    delete p.imageinfo[0].extmetadata.LicenseShortName;
    expect(normalizePage(p, "nature")).toBeNull();
  });
  test("rejects non-finite dimensions", () => {
    const p = page();
    p.imageinfo[0].width = Number.NaN;
    expect(normalizePage(p, "nature")).toBeNull();
  });
  test("rejects missing thumburl", () => {
    const p = page();
    delete p.imageinfo[0].thumburl;
    expect(normalizePage(p, "nature")).toBeNull();
  });
  test("missing creator is labelled unknown, not fabricated", () => {
    const p = page();
    p.imageinfo[0].extmetadata = {
      LicenseShortName: { value: "CC0" },
      LicenseUrl: { value: "https://creativecommons.org/publicdomain/zero/1.0/" },
    };
    expect(normalizePage(p, "nature")?.author).toBe("Creator unknown");
  });
  test("licence text is HTML-stripped", () => {
    const p = page();
    p.imageinfo[0].extmetadata.LicenseShortName = { value: "<b>CC BY-SA 4.0</b>" };
    expect(normalizePage(p, "nature")?.license).toBe("CC BY-SA 4.0");
  });
});

describe("licenceNote", () => {
  test("CC BY requires naming photographer", () => {
    expect(licenceNote("CC BY 4.0")).toMatch(/name the photographer/i);
  });
  test("share-alike requires same licence for edits", () => {
    expect(licenceNote("CC BY-SA 3.0")).toMatch(/same licence/i);
  });
  test("CC0 needs no credit", () => {
    expect(licenceNote("CC0")).toMatch(/not required/i);
  });
});

describe("thumb widths", () => {
  test("snapWidth rejects nonsense widths", () => {
    expect(() => snapWidth(Number.NaN)).toThrow();
    expect(() => snapWidth(0)).toThrow();
    expect(() => snapWidth(-5)).toThrow();
  });
  test("snapWidth snaps up to allowed widths", () => {
    expect(snapWidth(600)).toBe(1280);
    expect(snapWidth(500)).toBe(500);
  });
  test("thumbForWidth rewrites width segment", () => {
    expect(
      thumbForWidth(
        "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Foo.jpg/1280px-Foo.jpg",
        500,
      ),
    ).toContain("/500px-Foo.jpg");
  });
  test("thumbForWidth throws on non-thumb URL", () => {
    expect(() => thumbForWidth("https://example.com/foo.jpg", 500)).toThrow();
  });
});
