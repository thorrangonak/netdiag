// Her edit/release sonrası: `npm run bump` ile patch versiyon arttır.
// Tek yerden — 4 dosyayı (package.json, ui/package.json, tauri.conf.json,
// src-tauri/Cargo.toml, Sidebar.tsx) senkron tutar.
//
// Kullanım:
//   npm run bump          → 0.2.0 → 0.2.1
//   npm run bump minor    → 0.2.5 → 0.3.0
//   npm run bump major    → 0.3.0 → 1.0.0
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const KIND = process.argv[2] || "patch"; // patch | minor | major

function bump(version, kind) {
  const [major, minor, patch] = version.split(".").map(Number);
  if (kind === "major") return `${major + 1}.0.0`;
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function updateJson(path, version) {
  const content = readFileSync(path, "utf8");
  const updated = content.replace(/"version"\s*:\s*"[^"]+"/, `"version": "${version}"`);
  writeFileSync(path, updated);
  console.log(`  ✓ ${path.replace(ROOT, ".")}`);
}

function updateCargo(path, version) {
  const content = readFileSync(path, "utf8");
  const updated = content.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
  writeFileSync(path, updated);
  console.log(`  ✓ ${path.replace(ROOT, ".")}`);
}

function updateSidebar(path, version) {
  const content = readFileSync(path, "utf8");
  const updated = content.replace(/v\d+\.\d+\.\d+ · Beta/, `v${version} · Beta`);
  writeFileSync(path, updated);
  console.log(`  ✓ ${path.replace(ROOT, ".")}`);
}

// Mevcut versiyonu package.json'dan oku
const pkgPath = join(ROOT, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
const oldVersion = pkg.version;
const newVersion = bump(oldVersion, KIND);

console.log(`\n📦 Versiyon: ${oldVersion} → ${newVersion} (${KIND})\n`);

updateJson(pkgPath, newVersion);
updateJson(join(ROOT, "ui/package.json"), newVersion);
updateJson(join(ROOT, "src-tauri/tauri.conf.json"), newVersion);
updateCargo(join(ROOT, "src-tauri/Cargo.toml"), newVersion);
updateSidebar(join(ROOT, "ui/src/components/Sidebar.tsx"), newVersion);

console.log(`\n✨ Bitti. Yeni versiyon: ${newVersion}\n`);
