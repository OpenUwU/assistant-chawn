import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
	CATEGORIES,
	DiskCache,
	listStyles,
	matchStyleNames,
	normalizePin,
	normalizeStyle,
	PinterestScraper,
	PinterestValidationError,
	STYLES,
} from "../src/utils/pinterest.js";
import pfpCommand from "../src/commands/media/pfp.js";
import bannerCommand from "../src/commands/media/banner.js";
import { ApplicationCommandOptionType } from "../src/discord/types.js";
import { getCommandKey } from "../src/discord/commandTree.js";
import { PINTEREST_COMMAND_COOLDOWN_MS } from "../src/utils/pinterestCommand.js";

describe("Pinterest scraper port", () => {
	it("exposes 50 styles with pfp and banner queries", () => {
		const styles = listStyles();
		assert.equal(styles.length, 50);
		assert.equal(Object.keys(STYLES).length, 50);
		for (const style of styles) {
			assert.ok(style.pfp_queries.length > 0, `${style.name} pfp queries`);
			assert.ok(
				style.banner_queries.length > 0,
				`${style.name} banner queries`,
			);
		}
	});

	it("normalizes styles and aliases case-insensitively", () => {
		assert.equal(normalizeStyle("anime"), "Anime");
		assert.equal(normalizeStyle("e-girl"), "Egirl");
		assert.equal(normalizeStyle("opium"), "Opiumcore");
		assert.equal(normalizeStyle("kpop"), "K-Pop");
		assert.throws(() => normalizeStyle("not-a-style"), PinterestValidationError);
		assert.match(matchStyleNames("an").join(","), /Anime/);
		assert.ok(matchStyleNames("", 25).length <= 25);
	});

	it("normalizes pins and resolves direct pinimg links offline", async () => {
		const pin = normalizePin(
			{
				id: "12345",
				title: "  Hello  ",
				images: {
					"236x": { url: "https://i.pinimg.com/236x/a/b.jpg", width: 236, height: 236 },
					orig: { url: "https://i.pinimg.com/originals/a/b.jpg", width: 1200, height: 1200 },
				},
			},
			"cat pfp",
		);
		assert.equal(pin.image_url, "https://i.pinimg.com/originals/a/b.jpg");
		assert.equal(pin.title, "Hello");
		assert.equal(pin.pin_url, "https://www.pinterest.com/pin/12345/");
		assert.equal(pin.query, "cat pfp");

		const scraper = new PinterestScraper({ cacheDir: join(tmpdir(), "pin-test") });
		const direct = await scraper.resolveDirect(
			"https://i.pinimg.com/736x/aa/bb/file.jpg",
		);
		assert.equal(direct.direct_url, "https://i.pinimg.com/originals/aa/bb/file.jpg");
		assert.equal(
			scraper.normalizeImageUrl("https://i.pinimg.com/236x/aa/bb/file.jpg", "736x"),
			"https://i.pinimg.com/736x/aa/bb/file.jpg",
		);
		assert.deepEqual(CATEGORIES, ["pfp", "banner"]);
	});

	it("writes and reads DiskCache entries with TTL", () => {
		const dir = mkdtempSync(join(tmpdir(), "pinterest-cache-"));
		try {
			const cache = new DiskCache(dir);
			cache.set("k", { ok: true });
			assert.deepEqual(cache.get("k", 60), { ok: true });
			assert.equal(cache.get("missing", 60), undefined);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("registers /media pfp and /media banner with autocomplete and high cooldown", () => {
		assert.equal(getCommandKey(pfpCommand), "media pfp");
		assert.equal(getCommandKey(bannerCommand), "media banner");
		for (const cmd of [pfpCommand, bannerCommand]) {
			assert.ok(cmd.cooldown >= 60_000);
			assert.equal(cmd.cooldown, PINTEREST_COMMAND_COOLDOWN_MS);
			const option = cmd.data.options?.[0];
			assert.equal(option?.type, ApplicationCommandOptionType.String);
			assert.equal(option?.autocomplete, true);
			assert.ok(cmd.autocomplete);
		}
	});
});
