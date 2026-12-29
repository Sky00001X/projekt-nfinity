import * as THREE from 'three';
import type { CreatureEntity, PickupEntity, PlayerState } from './types';
import { BUILDING_DEFS, CAR_DEFS, RADIO_STATION_POS, WATER_ZONES, WORLD_HALF_SIZE } from './worldData';

export interface PhoneMapRenderer {
  texture: THREE.CanvasTexture;
  update: (params: {
    player: PlayerState;
    pickups: PickupEntity[];
    creatures: CreatureEntity[];
    objectivePos: { x: number; z: number };
    elapsedSeconds: number;
  }) => void;
  dispose: () => void;
}

/**
 * Generates a live GTA-5-style tactical GPS map rendered onto an offscreen canvas
 * and uploaded directly as a Three.js CanvasTexture on the in-hand 3D smartphone.
 */
export function createPhoneMap(): PhoneMapRenderer {
  const width = 256;
  const height = 448;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  // Map view rectangle inside phone screen
  const mapTop = 58;
  const mapHeight = 328;
  const mapPadX = 12;
  const mapWidth = width - mapPadX * 2;
  const mapCenterX = mapPadX + mapWidth / 2;
  const mapCenterY = mapTop + mapHeight / 2;

  function worldToMap(wx: number, wz: number, px: number, pz: number, scale: number) {
    return {
      x: mapCenterX + (wx - px) * scale,
      y: mapCenterY + (wz - pz) * scale,
    };
  }

  return {
    texture,
    update: ({ player, pickups, creatures, objectivePos, elapsedSeconds }) => {
      // Background bezel glow + dark tactical map ground
      ctx.fillStyle = '#0c1210';
      ctx.fillRect(0, 0, width, height);

      // Status bar (top)
      ctx.fillStyle = '#070b09';
      ctx.fillRect(0, 0, width, 28);
      ctx.fillStyle = '#9aa8a0';
      ctx.font = 'bold 11px sans-serif';
      const mins = Math.floor(elapsedSeconds / 60);
      const hrs = 16 + Math.floor(mins / 60);
      const mm = String((24 + (mins % 60)) % 60).padStart(2, '0');
      ctx.fillText(`${hrs}:${mm}`, 12, 18);
      ctx.fillText('GPS', width - 58, 18);
      // Signal bars
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i < 3 ? '#c89a4c' : '#3a4640';
        ctx.fillRect(width - 28 + i * 5, 18 - (i + 1) * 3, 3, (i + 1) * 3);
      }

      // Header bar
      ctx.fillStyle = '#111916';
      ctx.fillRect(0, 28, width, 28);
      ctx.fillStyle = '#e8e4da';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('SEKTOR 4 · KARTE', 12, 47);

      // Clip inside tactical GPS viewport
      ctx.save();
      ctx.beginPath();
      ctx.rect(mapPadX, mapTop, mapWidth, mapHeight);
      ctx.clip();

      // Ground asphalt base
      ctx.fillStyle = '#19211d';
      ctx.fillRect(mapPadX, mapTop, mapWidth, mapHeight);

      const scale = 3.5; // pixels per meter (shows ~65m x 92m centered near player)
      const px = player.x;
      const pz = player.z;

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(130,150,140,0.12)';
      ctx.lineWidth = 1;
      for (let gx = -50; gx <= 50; gx += 10) {
        const s = worldToMap(gx, -50, px, pz, scale);
        ctx.beginPath();
        ctx.moveTo(s.x, mapTop);
        ctx.lineTo(s.x, mapTop + mapHeight);
        ctx.stroke();
      }
      for (let gz = -50; gz <= 50; gz += 10) {
        const s = worldToMap(-50, gz, px, pz, scale);
        ctx.beginPath();
        ctx.moveTo(mapPadX, s.y);
        ctx.lineTo(mapPadX + mapWidth, s.y);
        ctx.stroke();
      }

      // Main north-south avenue
      const rdL = worldToMap(-8, -WORLD_HALF_SIZE, px, pz, scale);
      const rdR = worldToMap(8, WORLD_HALF_SIZE, px, pz, scale);
      ctx.fillStyle = '#252d29';
      ctx.fillRect(rdL.x, rdL.y, rdR.x - rdL.x, rdR.y - rdL.y);

      // Water zones (flooded plaza & canal)
      ctx.fillStyle = 'rgba(54, 108, 114, 0.72)';
      for (const w of WATER_ZONES) {
        const p1 = worldToMap(w.minX, w.minZ, px, pz, scale);
        const p2 = worldToMap(w.maxX, w.maxZ, px, pz, scale);
        ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      }

      // Buildings
      for (const b of BUILDING_DEFS) {
        const p1 = worldToMap(b.x - b.w / 2, b.z - b.d / 2, px, pz, scale);
        ctx.fillStyle = b.style === 'brick' ? '#3d332d' : '#353c3b';
        ctx.fillRect(p1.x, p1.y, b.w * scale, b.d * scale);
        ctx.strokeStyle = 'rgba(232,228,218,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(p1.x, p1.y, b.w * scale, b.d * scale);
      }

      // Cars
      ctx.fillStyle = '#6c7270';
      for (const c of CAR_DEFS) {
        const cp = worldToMap(c.x, c.z, px, pz, scale);
        ctx.fillRect(cp.x - 3, cp.y - 4, 6, 8);
      }

      // Dashed GPS route line to active objective (GTA 5 style!)
      const objM = worldToMap(objectivePos.x, objectivePos.z, px, pz, scale);
      ctx.strokeStyle = '#d4a259';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(mapCenterX, mapCenterY);
      ctx.lineTo(objM.x, objM.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Pickups & Story Notes
      for (const p of pickups) {
        if (p.collected && p.kind !== 'radio') continue;
        const pm = worldToMap(p.x, p.z, px, pz, scale);
        if (p.kind === 'battery') {
          ctx.fillStyle = '#f0bc4d';
          ctx.beginPath();
          ctx.arc(pm.x, pm.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0c1210';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (p.kind === 'note') {
          ctx.fillStyle = '#e8e4da';
          ctx.fillRect(pm.x - 2.5, pm.y - 2.5, 5, 5);
        } else if (p.kind === 'radio') {
          ctx.strokeStyle = '#6be09d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pm.x, pm.y, 6 + Math.sin(elapsedSeconds * 4) * 1.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#6be09d';
          ctx.beginPath();
          ctx.arc(pm.x, pm.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Nearby creatures (subtle red radar blips)
      for (const c of creatures) {
        if (c.state === 'dead') continue;
        const d = Math.hypot(c.x - px, c.z - pz);
        if (d > 28 && c.alertLevel < 0.25) continue;
        const cm = worldToMap(c.x, c.z, px, pz, scale);
        ctx.fillStyle = c.alertLevel > 0.45 ? '#ff5247' : 'rgba(227, 93, 75, 0.72)';
        ctx.beginPath();
        ctx.arc(cm.x, cm.y, c.kind === 'brute' ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Active objective pulsing diamond (if clamped inside view show edge hint)
      const dxO = objectivePos.x - px;
      const dzO = objectivePos.z - pz;
      const clampX = Math.max(mapPadX + 10, Math.min(mapPadX + mapWidth - 10, objM.x));
      const clampY = Math.max(mapTop + 10, Math.min(mapTop + mapHeight - 10, objM.y));
      ctx.save();
      ctx.translate(clampX, clampY);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f2bd57';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = '#0c1210';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();

      // Player rotating direction chevron (facing -Z when yaw=0)
      ctx.save();
      ctx.translate(mapCenterX, mapCenterY);
      ctx.rotate(-player.yaw);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0c1210';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Border frame around GPS screen
      ctx.strokeStyle = 'rgba(200, 154, 76, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(mapPadX, mapTop, mapWidth, mapHeight);

      // Footer info (Distance to objective + legend)
      const distM = Math.round(Math.hypot(dxO, dzO));
      ctx.fillStyle = '#0c1210';
      ctx.fillRect(0, mapTop + mapHeight + 2, width, height - (mapTop + mapHeight));
      ctx.fillStyle = '#d4a259';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(`ZIEL: ${distM} m`, 14, mapTop + mapHeight + 24);
      ctx.fillStyle = '#9aa8a0';
      ctx.font = '10px sans-serif';
      const radioLabel =
        player.batteries >= player.batteriesRequired
          ? 'FUNKSENDER'
          : `ZELLEN ${player.batteries}/${player.batteriesRequired}`;
      ctx.fillText(`${radioLabel}  ·  TAB SCHLIEßEN`, 14, mapTop + mapHeight + 44);

      // Reference radio constant so TS doesn't complain if unused
      void RADIO_STATION_POS;

      // Tiny home indicator bar at bottom of smartphone
      ctx.fillStyle = 'rgba(232,228,218,0.45)';
      ctx.fillRect(width / 2 - 36, height - 12, 72, 3.5);

      texture.needsUpdate = true;
    },
    dispose: () => {
      texture.dispose();
    },
  };
}
