import { describe, expect, it } from "vitest";
import { MAPS, getTrackGeometry } from "@snow-me-masti/shared";
import {
  buildBoostSensors,
  buildBoundaryColliders,
  buildObstacleColliders,
  buildRampColliders,
  buildTrackTrimeshData,
} from "./rapier-geometry.js";

describe("Rapier 3D geometry collider builders", () => {
  it("builds valid closed track trimesh vertices and upward-facing triangle indices", () => {
    const geometry = getTrackGeometry(MAPS[0].id);
    const mesh = buildTrackTrimeshData(geometry);

    expect(mesh.vertices).toBeInstanceOf(Float32Array);
    expect(mesh.indices).toBeInstanceOf(Uint32Array);
    expect(mesh.vertexCount).toBe(geometry.sampleCount * 4);
    expect(mesh.triangleCount).toBe(geometry.sampleCount * 3 * 2);
    expect(mesh.indices.every((idx) => idx < mesh.vertexCount)).toBe(true);

    // Check first triangle normal points upward (+Y)
    const i0 = mesh.indices[0] * 3;
    const i1 = mesh.indices[1] * 3;
    const i2 = mesh.indices[2] * 3;
    const ax = mesh.vertices[i1] - mesh.vertices[i0];
    const ay = mesh.vertices[i1 + 1] - mesh.vertices[i0 + 1];
    const az = mesh.vertices[i1 + 2] - mesh.vertices[i0 + 2];
    const bx = mesh.vertices[i2] - mesh.vertices[i0];
    const by = mesh.vertices[i2 + 1] - mesh.vertices[i0 + 1];
    const bz = mesh.vertices[i2 + 2] - mesh.vertices[i0 + 2];
    const ny = az * bx - ax * bz;
    expect(ny).toBeGreaterThan(0);
    expect(Number.isFinite(ay) && Number.isFinite(by)).toBe(true);
  });

  it("maps obstacles, ramps, boost pads, and boundary walls accurately across all maps", () => {
    for (const map of MAPS) {
      const geometry = getTrackGeometry(map.id);
      const obstacles = buildObstacleColliders(geometry);
      const ramps = buildRampColliders(geometry);
      const sensors = buildBoostSensors(geometry);
      const walls = buildBoundaryColliders(geometry);

      expect(obstacles.length).toBe(geometry.obstacles.length);
      expect(ramps.length).toBe(geometry.ramps.length);
      expect(sensors.length).toBe(geometry.boostPads.length);
      expect(walls.length).toBe(4);
      expect(ramps.every((r) => r.points.length === 18)).toBe(true);
    }
  });
});
