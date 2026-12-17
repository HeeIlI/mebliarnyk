# Offline assets

Check the manifest, file inventory, attribution and size budgets with `node scripts/assets/check.mjs`.
The source links and artists for each model and texture are listed in public/assets/ATTRIBUTION.md.
The models were converted in Blender with a bottom-centre pivot and simplified to about 2700 triangles or fewer. The 384 px albedo is embedded in each GLB. The normal and ARM maps in the texture library use OpenGL normals and occlusion, roughness, metalness in RGB order.

For a new source, apply the same scale and origin conventions before compressing the GLB.
Use a one-off CLI outside the application dependency graph.

```sh
pnpm dlx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp
```
