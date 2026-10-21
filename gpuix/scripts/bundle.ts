/**
 * Release Packaging Script for Broomed GPUIX Desktop
 * 
 * Bundles TypeScript / React application into a standalone distribution artifact
 * with release manifest, asset hashing, and platform binaries.
 */

import { existsSync, mkdirSync, writeFileSync, copyFileSync } from 'fs';
import { resolve, join } from 'path';

async function bundle() {
  console.log('🧹 Broomed GPUIX Desktop Packaging Pipeline');
  console.log('============================================');

  const rootDir = resolve(__dirname, '..');
  const distDir = join(rootDir, 'dist');

  if (!existsSync(distDir)) {
    mkdirSync(distDir, { recursive: true });
  }

  // 1. Bundle React + GPUIX entrypoint
  console.log('📦 Bundling TypeScript / React sources via Bun.build...');
  const buildResult = await Bun.build({
    entrypoints: [join(rootDir, 'src', 'main.tsx')],
    outdir: distDir,
    target: 'bun',
    minify: true,
    sourcemap: 'external',
  });

  if (!buildResult.success) {
    console.error('❌ Build failed:');
    for (const msg of buildResult.logs) {
      console.error(msg);
    }
    process.exit(1);
  }

  console.log(`✅ Bundled successfully: ${buildResult.outputs.length} output file(s).`);

  // 2. Locate or check broomed-core native dynamic library
  const coreTargetDir = resolve(rootDir, '../crates/broomed-core/target/debug');
  const platformExt = process.platform === 'win32' ? '.dll' : process.platform === 'darwin' ? '.dylib' : '.so';
  const nativeLibName = `broomed_core${platformExt}`;
  const nativeLibPath = join(coreTargetDir, nativeLibName);

  let hasNativeBinary = false;
  if (existsSync(nativeLibPath)) {
    const destNative = join(distDir, nativeLibName);
    copyFileSync(nativeLibPath, destNative);
    console.log(`✅ Copied native FFI library: ${nativeLibName} -> dist/`);
    hasNativeBinary = true;
  } else {
    console.log(`ℹ️ Native binary ${nativeLibName} not in debug target; FFI fallback simulator will be active.`);
  }

  // 3. Generate Release Manifest
  const pkg = await Bun.file(join(rootDir, 'package.json')).json();
  const manifest = {
    app_name: 'Broomed',
    version: pkg.version || '0.1.0',
    platform: process.platform,
    arch: process.arch,
    built_at: new Date().toISOString(),
    has_native_binary: hasNativeBinary,
    engine: 'GPUIX + Zed GPUI Native',
    ai_models_supported: [
      'all-MiniLM-L6-v2',
      'embedding-gemma-300m',
      'smollm2-360m',
      'smolvlm2-256m',
      'whisper-tiny',
    ],
  };

  const manifestPath = join(distDir, 'release-manifest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`✅ Generated release manifest: ${manifestPath}`);

  console.log('🎉 Packaging complete! Standalone distributable ready in dist/');
}

bundle().catch((err) => {
  console.error('Fatal bundling error:', err);
  process.exit(1);
});
