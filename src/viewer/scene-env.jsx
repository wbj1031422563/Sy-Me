/*
 * SceneViewer 的环境/渲染层：地面、后期特效、渲染器设置与截图。拆分自
 * SceneViewer.jsx。
 */
/* eslint-disable react-refresh/only-export-components -- getToneMapping 是主壳初始化渲染器用的映射工具，与组件同源 */
import { useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  BrightnessContrast,
  EffectComposer,
  HueSaturation,
  Noise,
  SMAA,
  Vignette,
} from "@react-three/postprocessing";
import * as THREE from "three";
import RgbColorGrade from "./RgbColorGrade.jsx";

function SceneGround({ config }) {
  if (!config?.enabled) return null;
  const size = config.size ?? 40;
  return (
    <>
      <mesh
        position={[0, config.y ?? 0, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial
          color={config.color || "#11161b"}
          metalness={config.metalness ?? 0.12}
          roughness={config.roughness ?? 0.62}
        />
      </mesh>
      {config.grid && (
        <gridHelper
          args={[
            size,
            config.grid.divisions ?? 40,
            config.grid.colorCenter || "#45515b",
            config.grid.color || "#202a31",
          ]}
          position={[0, (config.y ?? 0) + 0.002, 0]}
        />
      )}
    </>
  );
}

function SceneEffects({ config }) {
  if (!config?.enabled) return null;
  const colorGrade = config.colorGrade || {};
  const rgbGain = colorGrade.rgbGain || [1, 1, 1];
  const rgbLift = colorGrade.rgbLift || [0, 0, 0];
  const rgbGamma = colorGrade.rgbGamma || [1, 1, 1];
  const hasColorGrade = colorGrade.enabled !== false && (
    colorGrade.hue !== 0
    || colorGrade.saturation !== 0
    || colorGrade.brightness !== 0
    || colorGrade.contrast !== 0
    || rgbGain.some((value, index) => Number(value) !== [1, 1, 1][index])
    || rgbLift.some((value, index) => Number(value) !== [0, 0, 0][index])
    || rgbGamma.some((value, index) => Number(value) !== [1, 1, 1][index])
  );
  const hasPostEffect = hasColorGrade || config.bloom?.enabled || config.vignette?.enabled || config.noise?.enabled;
  const hasSmaa = Boolean(config.smaa?.enabled);
  if (!hasPostEffect && !hasSmaa) return null;
  return (
    <EffectComposer multisampling={config.multisampling ?? 0}>
      {hasSmaa && <SMAA />}
      {hasColorGrade && (
        <>
          <HueSaturation
            hue={THREE.MathUtils.degToRad(colorGrade.hue ?? 0)}
            saturation={colorGrade.saturation ?? 0}
          />
          <BrightnessContrast
            brightness={colorGrade.brightness ?? 0}
            contrast={colorGrade.contrast ?? 0}
          />
          <RgbColorGrade
            gain={colorGrade.rgbGain}
            lift={colorGrade.rgbLift}
            gamma={colorGrade.rgbGamma}
          />
        </>
      )}
      {config.bloom?.enabled && (
        <Bloom
          luminanceThreshold={config.bloom.threshold ?? 0.75}
          intensity={config.bloom.intensity ?? 1.1}
          radius={config.bloom.radius ?? 0.7}
          mipmapBlur
          luminanceSmoothing={0.08}
        />
      )}
      {config.vignette?.enabled && (
        <Vignette
          eskil
          offset={config.vignette.offset ?? 0.25}
          darkness={config.vignette.darkness ?? 0.65}
        />
      )}
      {config.noise?.enabled && (
        <Noise opacity={config.noise.opacity ?? 0.025} />
      )}
    </EffectComposer>
  );
}

function getToneMapping(name) {
  return {
    None: THREE.NoToneMapping,
    Linear: THREE.LinearToneMapping,
    ACESFilmic: THREE.ACESFilmicToneMapping,
    Cineon: THREE.CineonToneMapping,
  }[name] ?? THREE.NoToneMapping;
}

function RendererSettings({ renderer }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMapping = getToneMapping(renderer.toneMapping);
    gl.toneMappingExposure = renderer.exposure ?? 1;
    gl.shadowMap.enabled = renderer.shadows !== false;
    gl.outputColorSpace = THREE.SRGBColorSpace;
  }, [gl, renderer.exposure, renderer.shadows, renderer.toneMapping]);
  return null;
}

function SceneCapture({ requestRef, requestToken }) {
  const { gl, scene, camera, invalidate } = useThree();

  useEffect(() => {
    if (requestToken > 0) invalidate();
  }, [invalidate, requestToken]);

  useFrame(() => {
    const resolve = requestRef.current;
    if (!resolve) return;
    requestRef.current = null;

    let target = null;
    let previousTarget = null;
    try {
      const size = gl.getDrawingBufferSize(new THREE.Vector2());
      const width = Math.max(1, Math.floor(size.x));
      const height = Math.max(1, Math.floor(size.y));
      target = new THREE.WebGLRenderTarget(width, height, {
        depthBuffer: true,
        stencilBuffer: false,
        colorSpace: THREE.SRGBColorSpace,
      });
      previousTarget = gl.getRenderTarget();
      gl.setRenderTarget(target);
      gl.clear();
      gl.render(scene, camera);
      const pixels = new Uint8Array(width * height * 4);
      gl.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      gl.setRenderTarget(previousTarget);

      const output = document.createElement("canvas");
      output.width = width;
      output.height = height;
      const context = output.getContext("2d");
      if (!context) {
        resolve(null);
        return;
      }
      const imageData = context.createImageData(width, height);
      const rowSize = width * 4;
      for (let row = 0; row < height; row += 1) {
        const sourceOffset = (height - row - 1) * rowSize;
        imageData.data.set(pixels.subarray(sourceOffset, sourceOffset + rowSize), row * rowSize);
      }
      context.putImageData(imageData, 0, 0);
      resolve(output.toDataURL("image/png"));
    } catch {
      resolve(null);
    } finally {
      if (gl.getRenderTarget() === target) gl.setRenderTarget(previousTarget);
      target?.dispose();
    }
  });

  return null;
}

export {
  SceneGround,
  SceneEffects,
  getToneMapping,
  RendererSettings,
  SceneCapture,
};
