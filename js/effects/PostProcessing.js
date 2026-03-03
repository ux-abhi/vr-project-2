import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * PostProcessing - bloom, vignette, color grading, FXAA, film grain.
 * Enhances visual quality with a cinematic post-processing pipeline.
 */
export class PostProcessing {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = true;

    this._setupComposer();
  }

  _setupComposer() {
    const size = this.renderer.getSize(new THREE.Vector2());

    this.composer = new EffectComposer(this.renderer);

    // Base render pass
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Bloom - soft glow around bright areas
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.x, size.y),
      0.4,   // strength
      0.6,   // radius
      0.85   // threshold
    );
    this.composer.addPass(this.bloomPass);

    // Custom vignette + color grading shader
    this.vignettePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        vignetteOffset: { value: 0.95 },
        vignetteDarkness: { value: 1.1 },
        saturation: { value: 1.12 },
        contrast: { value: 1.05 },
        brightness: { value: 0.02 },
        time: { value: 0.0 },
        filmGrainIntensity: { value: 0.03 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float vignetteOffset;
        uniform float vignetteDarkness;
        uniform float saturation;
        uniform float contrast;
        uniform float brightness;
        uniform float time;
        uniform float filmGrainIntensity;
        varying vec2 vUv;

        // Film grain noise
        float random(vec2 co) {
          return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
          vec4 color = texture2D(tDiffuse, vUv);

          // Vignette
          vec2 uv = (vUv - vec2(0.5)) * vec2(vignetteOffset);
          float vignette = clamp(1.0 - dot(uv, uv), 0.0, 1.0);
          vignette = pow(vignette, vignetteDarkness);
          color.rgb *= vignette;

          // Saturation adjustment
          float luminance = dot(color.rgb, vec3(0.299, 0.587, 0.114));
          color.rgb = mix(vec3(luminance), color.rgb, saturation);

          // Contrast
          color.rgb = (color.rgb - 0.5) * contrast + 0.5;

          // Brightness
          color.rgb += brightness;

          // Subtle film grain
          float grain = random(vUv + fract(time)) * filmGrainIntensity;
          color.rgb += grain - filmGrainIntensity * 0.5;

          // Clamp
          color.rgb = clamp(color.rgb, 0.0, 1.0);

          gl_FragColor = color;
        }
      `,
    });
    this.composer.addPass(this.vignettePass);

    // FXAA anti-aliasing
    this.fxaaPass = new ShaderPass(FXAAShader);
    const pixelRatio = this.renderer.getPixelRatio();
    this.fxaaPass.material.uniforms['resolution'].value.x = 1 / (size.x * pixelRatio);
    this.fxaaPass.material.uniforms['resolution'].value.y = 1 / (size.y * pixelRatio);
    this.composer.addPass(this.fxaaPass);

    // Output pass for correct color space
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  setSize(width, height) {
    this.composer.setSize(width, height);
    const pixelRatio = this.renderer.getPixelRatio();
    this.fxaaPass.material.uniforms['resolution'].value.x = 1 / (width * pixelRatio);
    this.fxaaPass.material.uniforms['resolution'].value.y = 1 / (height * pixelRatio);
  }

  update(dt, elapsed) {
    this.vignettePass.uniforms.time.value = elapsed;
  }

  render() {
    if (this.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  setBloomStrength(strength) {
    this.bloomPass.strength = strength;
  }

  setVignetteIntensity(darkness) {
    this.vignettePass.uniforms.vignetteDarkness.value = darkness;
  }

  dispose() {
    this.composer.dispose();
  }
}
