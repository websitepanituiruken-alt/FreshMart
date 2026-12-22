import * as THREE from 'three';
import type { ProductDefinition } from '../types/store';
import { createProductLabelTexture } from './textures';

/**
 * Shared procedural material cache so identical products share GPU textures & materials.
 */
export class ProductMeshFactory {
  private labelCache = new Map<string, THREE.MeshStandardMaterial>();
  private anisotropy: number;

  // Shared minor materials
  private capDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.08 });
  private stemMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.85, metalness: 0.0 });
  private leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.65, metalness: 0.0 });
  private metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
  private clearPlasticMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    roughness: 0.12,
    metalness: 0.05,
    depthWrite: false,
  });

  // Track created geometries/textures for disposal
  private disposableTextures: THREE.Texture[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];

  constructor(anisotropy: number) {
    this.anisotropy = anisotropy;
  }

  private getLabelMaterial(product: ProductDefinition): THREE.MeshStandardMaterial {
    const existing = this.labelCache.get(product.id);
    if (existing) return existing;
    const tex = createProductLabelTexture(product, this.anisotropy);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.48,
      metalness: product.shape === 'can' ? 0.42 : 0.04,
    });
    this.labelCache.set(product.id, mat);
    this.disposableTextures.push(tex);
    this.disposableMaterials.push(mat);
    return mat;
  }

  private regMat(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    this.disposableMaterials.push(mat);
    return mat;
  }

  private regGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposableGeometries.push(geo);
    return geo;
  }

  /**
   * Builds a composite multi-part 3D product pivoted strictly at bottom-center (y = 0).
   */
  public buildProductMesh(product: ProductDefinition): THREE.Group {
    const g = new THREE.Group();
    const labelMat = this.getLabelMaterial(product);
    const bodyMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: product.primaryColor,
        roughness: product.shape === 'can' ? 0.28 : product.shape.includes('box') ? 0.68 : 0.42,
        metalness: product.shape === 'can' ? 0.72 : product.shape === 'speaker' ? 0.35 : 0.04,
      }),
    );
    const accentMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: product.accentColor,
        roughness: 0.38,
        metalness: 0.12,
      }),
    );
    const secondaryMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: product.secondaryColor,
        roughness: 0.52,
        metalness: 0.06,
      }),
    );

    switch (product.shape) {
      case 'box':
      case 'tall_box':
      case 'electronics_box':
      case 'tablet_box': {
        const w = product.shape === 'tablet_box' ? 0.24 : product.shape === 'tall_box' ? 0.17 : 0.2;
        const h = product.shape === 'tall_box' ? 0.28 : product.shape === 'tablet_box' ? 0.18 : 0.22;
        const d = product.shape === 'tablet_box' ? 0.045 : 0.085;
        const box = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(w, h, d)), [
          bodyMat,
          bodyMat,
          accentMat,
          bodyMat,
          labelMat,
          labelMat,
        ]);
        box.position.y = h / 2;
        box.castShadow = true;
        box.receiveShadow = true;
        g.add(box);

        // Top crease / hang-tab detail
        const tab = new THREE.Mesh(
          this.regGeo(new THREE.BoxGeometry(w * 0.92, 0.014, d * 0.9)),
          secondaryMat,
        );
        tab.position.y = h + 0.007;
        g.add(tab);
        break;
      }

      case 'carton': {
        const w = 0.1;
        const h = 0.21;
        const d = 0.1;
        const body = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(w, h, d)), labelMat);
        body.position.y = h / 2;
        body.castShadow = true;
        g.add(body);

        // Gabled milk/juice roof
        const roof = new THREE.Mesh(this.regGeo(new THREE.ConeGeometry(0.072, 0.06, 4)), secondaryMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = h + 0.03;
        g.add(roof);

        const cap = new THREE.Mesh(this.regGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 12)), accentMat);
        cap.position.set(0.02, h + 0.038, 0.024);
        cap.rotation.x = 0.65;
        g.add(cap);
        break;
      }

      case 'bottle':
      case 'wide_bottle':
      case 'spray': {
        const r = product.shape === 'wide_bottle' ? 0.068 : 0.052;
        const h = product.shape === 'spray' ? 0.2 : 0.22;
        const body = new THREE.Mesh(this.regGeo(new THREE.CylinderGeometry(r, r * 0.96, h, 16)), labelMat);
        body.position.y = h / 2;
        body.castShadow = true;
        g.add(body);

        const shoulder = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(r * 0.42, r, 0.055, 14)),
          bodyMat,
        );
        shoulder.position.y = h + 0.027;
        g.add(shoulder);

        const cap = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.038, 12)),
          accentMat,
        );
        cap.position.y = h + 0.068;
        g.add(cap);

        if (product.shape === 'spray') {
          const nozzle = new THREE.Mesh(
            this.regGeo(new THREE.BoxGeometry(0.095, 0.032, 0.032)),
            this.capDarkMat,
          );
          nozzle.position.set(0.025, h + 0.088, 0);
          g.add(nozzle);
        }
        break;
      }

      case 'jug': {
        const body = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.16, 0.22, 0.12)), bodyMat);
        body.position.y = 0.11;
        body.castShadow = true;
        g.add(body);

        // Front wrap label
        const label = new THREE.Mesh(this.regGeo(new THREE.PlaneGeometry(0.135, 0.14)), labelMat);
        label.position.set(0, 0.11, 0.062);
        g.add(label);

        const neck = new THREE.Mesh(this.regGeo(new THREE.CylinderGeometry(0.026, 0.034, 0.045, 12)), bodyMat);
        neck.position.set(-0.028, 0.24, 0);
        g.add(neck);

        const cap = new THREE.Mesh(this.regGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.026, 12)), secondaryMat);
        cap.position.set(-0.028, 0.27, 0);
        g.add(cap);

        // Side handle bar
        const handle = new THREE.Mesh(this.regGeo(new THREE.TorusGeometry(0.038, 0.012, 8, 16, Math.PI)), bodyMat);
        handle.position.set(0.072, 0.145, 0);
        handle.rotation.z = -Math.PI / 2;
        g.add(handle);
        break;
      }

      case 'can': {
        const body = new THREE.Mesh(this.regGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.155, 16)), labelMat);
        body.position.y = 0.08;
        body.castShadow = true;
        g.add(body);

        const rimTop = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(0.04, 0.042, 0.012, 16)),
          this.metalMat,
        );
        rimTop.position.y = 0.16;
        g.add(rimTop);

        const rimBot = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(0.042, 0.038, 0.012, 16)),
          this.metalMat,
        );
        rimBot.position.y = 0.006;
        g.add(rimBot);
        break;
      }

      case 'jar':
      case 'tub': {
        const r = product.shape === 'tub' ? 0.075 : 0.06;
        const h = product.shape === 'tub' ? 0.115 : 0.13;
        const body = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(r * 1.04, r * 0.9, h, 18)),
          labelMat,
        );
        body.position.y = h / 2;
        body.castShadow = true;
        g.add(body);

        const lid = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.026, 18)),
          secondaryMat,
        );
        lid.position.y = h + 0.012;
        g.add(lid);
        break;
      }

      case 'bag':
      case 'pouch': {
        const w = product.shape === 'pouch' ? 0.17 : 0.19;
        const h = product.shape === 'pouch' ? 0.24 : 0.25;
        const d = product.shape === 'pouch' ? 0.08 : 0.095;
        const main = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(w, h * 0.85, d)), labelMat);
        main.position.y = h * 0.425;
        main.scale.set(1, 1, 0.92);
        main.castShadow = true;
        g.add(main);

        // Crimped top seal
        const seal = new THREE.Mesh(
          this.regGeo(new THREE.BoxGeometry(w * 1.04, h * 0.16, 0.016)),
          accentMat,
        );
        seal.position.y = h * 0.9;
        g.add(seal);
        break;
      }

      case 'tray': {
        const tray = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.24, 0.055, 0.18)), bodyMat);
        tray.position.y = 0.028;
        tray.castShadow = true;
        g.add(tray);

        const band = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.242, 0.022, 0.182)), labelMat);
        band.position.y = 0.055;
        g.add(band);

        const lid = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.23, 0.02, 0.17)), this.clearPlasticMat);
        lid.position.y = 0.068;
        g.add(lid);
        break;
      }

      case 'loaf': {
        const base = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.24, 0.09, 0.13)), bodyMat);
        base.position.y = 0.045;
        base.castShadow = true;
        g.add(base);

        const dome = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(0.066, 0.066, 0.24, 14, 1, false, 0, Math.PI)),
          bodyMat,
        );
        dome.rotation.z = Math.PI / 2;
        dome.position.y = 0.088;
        g.add(dome);

        // Paper wrap sleeve
        const sleeve = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.09, 0.13, 0.14)), labelMat);
        sleeve.position.y = 0.065;
        g.add(sleeve);
        break;
      }

      case 'croissant_pack': {
        const tray = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.22, 0.025, 0.16)), secondaryMat);
        tray.position.y = 0.0125;
        g.add(tray);

        for (const ox of [-0.05, 0.05]) {
          const cro = new THREE.Mesh(
            this.regGeo(new THREE.TorusGeometry(0.036, 0.018, 8, 12, Math.PI * 1.1)),
            bodyMat,
          );
          cro.position.set(ox, 0.042, 0);
          cro.rotation.x = Math.PI / 2;
          cro.rotation.z = -0.5;
          cro.castShadow = true;
          g.add(cro);
        }

        const dome = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.22, 0.075, 0.16)), this.clearPlasticMat);
        dome.position.y = 0.055;
        g.add(dome);
        break;
      }

      case 'apple_cluster':
      case 'orange_cluster':
      case 'tomato_cluster': {
        const basket = new THREE.Mesh(
          this.regGeo(new THREE.BoxGeometry(0.24, 0.045, 0.18)),
          this.regMat(new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.9 })),
        );
        basket.position.y = 0.0225;
        g.add(basket);

        const fruitCoords = [
          [-0.055, 0.08, -0.025],
          [0.055, 0.08, -0.025],
          [0, 0.08, 0.04],
          [-0.028, 0.132, 0.005],
          [0.03, 0.132, 0.005],
        ];
        const fruitGeo = this.regGeo(new THREE.SphereGeometry(0.042, 12, 10));
        for (const [fx, fy, fz] of fruitCoords) {
          const f = new THREE.Mesh(fruitGeo, bodyMat);
          f.position.set(fx, fy, fz);
          f.scale.set(1, 0.92, 1);
          f.castShadow = true;
          g.add(f);

          const stem = new THREE.Mesh(this.regGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.022, 6)), this.stemMat);
          stem.position.set(fx, fy + 0.038, fz);
          g.add(stem);
        }
        break;
      }

      case 'banana_bunch': {
        const curveMat = bodyMat;
        for (const oz of [-0.04, 0, 0.04]) {
          const b = new THREE.Mesh(
            this.regGeo(new THREE.TorusGeometry(0.095, 0.018, 8, 12, Math.PI * 0.72)),
            curveMat,
          );
          b.position.set(-0.02, 0.11, oz);
          b.rotation.z = -Math.PI * 0.85;
          b.castShadow = true;
          g.add(b);
        }
        const tip = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.04, 0.03, 0.11)), this.stemMat);
        tip.position.set(-0.06, 0.16, 0);
        g.add(tip);
        break;
      }

      case 'broccoli': {
        const stalk = new THREE.Mesh(this.regGeo(new THREE.CylinderGeometry(0.034, 0.028, 0.09, 10)), secondaryMat);
        stalk.position.y = 0.045;
        g.add(stalk);

        const florets = [
          [0, 0.12, 0, 0.056],
          [-0.045, 0.105, 0.02, 0.04],
          [0.045, 0.105, 0.02, 0.04],
          [0, 0.105, -0.042, 0.04],
        ];
        for (const [fx, fy, fz, fr] of florets) {
          const m = new THREE.Mesh(this.regGeo(new THREE.SphereGeometry(fr, 10, 8)), this.leafMat);
          m.position.set(fx, fy, fz);
          m.castShadow = true;
          g.add(m);
        }
        break;
      }

      case 'headphones': {
        // Retail plinth box + sculpted headband showcase on top
        const base = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.22, 0.06, 0.16)), labelMat);
        base.position.y = 0.03;
        base.castShadow = true;
        g.add(base);

        const band = new THREE.Mesh(
          this.regGeo(new THREE.TorusGeometry(0.072, 0.012, 8, 20, Math.PI)),
          this.capDarkMat,
        );
        band.position.y = 0.13;
        g.add(band);

        for (const side of [-1, 1]) {
          const cup = new THREE.Mesh(
            this.regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 14)),
            bodyMat,
          );
          cup.rotation.z = Math.PI / 2;
          cup.position.set(side * 0.072, 0.11, 0);
          g.add(cup);

          const ring = new THREE.Mesh(
            this.regGeo(new THREE.TorusGeometry(0.024, 0.004, 6, 14)),
            accentMat,
          );
          ring.rotation.y = Math.PI / 2;
          ring.position.set(side * 0.087, 0.11, 0);
          g.add(ring);
        }
        break;
      }

      case 'speaker': {
        const body = new THREE.Mesh(
          this.regGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.19, 18)),
          bodyMat,
        );
        body.rotation.z = Math.PI / 2;
        body.position.y = 0.06;
        body.castShadow = true;
        g.add(body);

        for (const side of [-1, 1]) {
          const cone = new THREE.Mesh(
            this.regGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.01, 16)),
            accentMat,
          );
          cone.rotation.z = Math.PI / 2;
          cone.position.set(side * 0.098, 0.06, 0);
          g.add(cone);
        }
        break;
      }

      default: {
        const box = new THREE.Mesh(this.regGeo(new THREE.BoxGeometry(0.18, 0.2, 0.1)), labelMat);
        box.position.y = 0.1;
        box.castShadow = true;
        g.add(box);
      }
    }

    return g;
  }

  public dispose() {
    this.disposableTextures.forEach((t) => t.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.disposableGeometries.forEach((g) => g.dispose());
    this.capDarkMat.dispose();
    this.stemMat.dispose();
    this.leafMat.dispose();
    this.metalMat.dispose();
    this.clearPlasticMat.dispose();
    this.labelCache.clear();
  }
}
