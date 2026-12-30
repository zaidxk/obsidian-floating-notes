// Run node tests/test-opacity.cjs after npm run build. No vault or native module required.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const test = require("node:test");

function fixture(platform = "darwin") {
	const obsidian = {
		MarkdownView: class {}, Plugin: class {}, PluginSettingTab: class {},
		normalizePath: path => path.replace(/^\//, ""),
	};
	const module = { exports: {} };
	runInNewContext(readFileSync("main.js", "utf8"), {
		module, Buffer, process: { platform }, console: { warn() {} },
		require: id => id === "obsidian" ? obsidian : require(id),
	});
	const plugin = new module.exports.default();
	const classes = new Set();
	const root = { dataset: {},
		classList: { add: c => classes.add(c), remove: c => classes.delete(c) },
		style: {
			getPropertyValue(key) { return this[key]; },
			setProperty(key, value) { this[key] = value; },
			removeProperty(key) { delete this[key]; },
		},
	};
	const win = { document: { documentElement: root } };
	const view = Object.assign(new obsidian.MarkdownView(), {
		file: { path: "Notes/Quick.md" }, containerEl: { ownerDocument: win.document },
	});
	const leaves = [{ view }];
	const bw = {
		color: "#202020", opacity: 1, effects: [],
		isDestroyed: () => false,
		getBackgroundColor() { return this.color; },
		setBackgroundColor(color) { this.color = color; },
		setVibrancy(effect) { this.effects.push(effect); },
		setOpacity(value) { this.opacity = value; },
		setFocusable() {}, setIgnoreMouseEvents() {}, setSkipTaskbar() {}, focus() {},
	};
	Object.assign(plugin, {
		settings: { scratchGlass: true, scratchTint: 30, mode: "fixed", fixedNotePath: "/Notes/Quick.md", opacity: 0.3 },
		popoutBW: bw, captureWindow: { win }, popoutLeaves: () => leaves,
		rememberPreviousApp() {}, applyBackgroundThrottling() {}, removeDockToggles() {}, stopServer() {},
	});
	return { plugin, win, view, root, leaves, bw, glass: () => classes.has("floating-scratch-glass") };
}

test("tint changes never dim text or recreate vibrancy", () => {
	const { plugin, bw, root, glass } = fixture();
	for (const [input, expected] of [[30, 30], [-1, 0], [110, 100], [NaN, 75]]) {
		plugin.settings.scratchTint = input;
		plugin.updateGlass();
		assert.ok(glass());
		assert.equal(root.style["--scratch-tint"], expected + "%");
		assert.equal(bw.opacity, 1);
	}
	assert.deepEqual(bw.effects, ["sidebar"]);
	plugin.settings.scratchGlass = false;
	plugin.updateGlass();
	assert.equal(glass(), false);
	assert.equal(root.style["--scratch-tint"], undefined);
	assert.equal(bw.opacity, 1);
	assert.equal(bw.color, "#202020");
	assert.deepEqual(bw.effects, ["sidebar", null]);
});

test("migrate legacy opacity in new note mode and retain the fixed note tint", async () => {
	for (const mode of ["fixed", "new", "daily", "active", "view"]) {
		const {plugin, root, bw, glass, leaves} = fixture();
		plugin.loadData = async () => ({ mode, scratchGlass:true, scratchTint:100, opacity:0.6 });
		await plugin.loadSettings();
		assert.equal(plugin.settings.opacity, undefined);
		plugin.popoutHidden = true;
		bw.opacity = 0;
		plugin.showPopout();
		assert.equal(root.style["--scratch-tint"], mode === "fixed" ? "100%" : "60%");
		assert.equal(bw.opacity, 1);
		leaves.push({});
		plugin.updateGlass();
		assert.ok(glass());
		assert.equal(bw.opacity, 1);
	}
});

test("hidden updates stay hidden and unloading restores the visible window", () => {
	const { plugin, bw, glass } = fixture();
	plugin.popoutHidden = true;
	bw.opacity = 0;
	plugin.updateGlass();
	assert.equal(bw.opacity, 0);
	plugin.onunload();
	assert.equal(glass(), false);
	assert.equal(bw.opacity, 1);
	assert.equal(bw.color, "#202020");
});

test("closed windows and unsupported or failing APIs are safe", () => {
	const f = fixture();
	f.plugin.updateGlass();
	f.win.closed = true;
	f.bw.isDestroyed = () => { throw Error("remote disconnected"); };
	f.plugin.resetState();
	assert.equal(f.plugin.popoutBW, null);
	const missing = fixture();
	delete missing.bw.setVibrancy;
	const broken = fixture();
	broken.bw.setVibrancy = () => { throw Error("unsupported"); };
	for (const g of [fixture("linux"), fixture("win32"), missing, broken]) {
		g.plugin.updateGlass();
		assert.equal(g.glass(), false);
		assert.equal(g.bw.opacity, 1);
		assert.equal(g.bw.color, "#202020");
		assert.deepEqual(g.bw.effects, []);
	}
});

test("only the matching opt-in build can request the native helper", () => {
	const { plugin, bw, win } = fixture();
	const requested = [];
	const nativeBuild = readFileSync("main.js", "utf8").includes("scratch-effect.node");
	const base = require("node:path").dirname(process.cwd());
	plugin.app = { vault: { adapter: { getBasePath: () => base } } };
	plugin.manifest = { dir: require("node:path").basename(process.cwd()) };
	win.electron = { remote: { require: () => ({ keepActive: id => requested.push(id) }) } };
	bw.getNativeWindowHandle = () => Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8);
	plugin.updateGlass();
	assert.deepEqual(requested, nativeBuild ? ["0807060504030201"] : []);
});
