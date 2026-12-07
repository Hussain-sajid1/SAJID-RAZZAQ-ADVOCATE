// The scene with a soft glow, in one full-size pass. The blur works on small copies of
// the picture (a half, a quarter, an eighth...), so it costs little on laptop graphics.
import * as T from 'three';

export function makeGlow(r, scene, cam) {
  const rt = (samples = 0) => {
    const t = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples, depthBuffer: samples > 0 });
    t.texture.format = T.RGBFormat; t.texture.internalFormat = 'R11F_G11F_B10F'; // half the memory of RGBA16F
    return t;
  };
  const full = rt(4), mips = Array.from({ length: 7 }, () => rt()), ups = Array.from({ length: 6 }, () => rt());
  const quad = new T.Mesh(new T.BufferGeometry()), qs = new T.Scene(), qc = new T.Camera();
  quad.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  quad.frustumCulled = false; qs.add(quad);
  const mat = (uniforms, body) => new T.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, toneMapped: true,
    vertexShader: 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'varying vec2 u;' + body });
  const px = { value: new T.Vector2() }, a = { value: null }, b = { value: null }, w = { value: 1 };
  const bright = mat({ a }, `uniform sampler2D a;void main(){vec3 c=min(texture2D(a,u).rgb,vec3(8.));
    float l=dot(c,vec3(.299,.587,.114));gl_FragColor=vec4(c*smoothstep(.74,.80,l),1.);}`);
  const down = mat({ a, px }, `uniform sampler2D a;uniform vec2 px;void main(){vec2 h=px;
    gl_FragColor=vec4((texture2D(a,u).rgb*4.+texture2D(a,u+h).rgb+texture2D(a,u-h).rgb+texture2D(a,u+vec2(h.x,-h.y)).rgb+texture2D(a,u-vec2(h.x,-h.y)).rgb)/8.,1.);}`);
  const up = mat({ a, b, px, w }, `uniform sampler2D a,b;uniform vec2 px;uniform float w;void main(){vec2 h=px;
    vec3 s=texture2D(a,u+vec2(-2.*h.x,0.)).rgb+texture2D(a,u+vec2(2.*h.x,0.)).rgb+texture2D(a,u+vec2(0.,2.*h.y)).rgb+texture2D(a,u-vec2(0.,2.*h.y)).rgb;
    s+=2.*(texture2D(a,u+h).rgb+texture2D(a,u-h).rgb+texture2D(a,u+vec2(h.x,-h.y)).rgb+texture2D(a,u-vec2(h.x,-h.y)).rgb);
    gl_FragColor=vec4(s/12.+texture2D(b,u).rgb*w,1.);}`);
  const out = mat({ a, b }, `uniform sampler2D a,b;void main(){gl_FragColor=vec4(texture2D(a,u).rgb+texture2D(b,u).rgb*.205,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`);
  const pass = (m, target) => { quad.material = m; r.setRenderTarget(target); r.render(qs, qc); };
  return {
    full,
    size(x, y) {
      full.setSize(x, y);
      mips.forEach((m, i) => { const k = 2 << i, mx = Math.max(1, Math.round(x / k)), my = Math.max(1, Math.round(y / k)); m.setSize(mx, my); if (ups[i]) ups[i].setSize(mx, my); });
    },
    render() {
      r.setRenderTarget(full); r.render(scene, cam);
      const clear = r.autoClear; r.autoClear = false; // every pass covers its whole target
      a.value = full.texture; pass(bright, mips[0]);
      for (let i = 1; i < mips.length; i++) { a.value = mips[i - 1].texture; px.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); pass(down, mips[i]); }
      let src = mips[6];
      for (let i = 5; i >= 1; i--) { a.value = src.texture; b.value = mips[i].texture; w.value = i === 1 ? 1.6 : 1; px.value.set(.5 / src.width, .5 / src.height); pass(up, ups[i]); src = ups[i]; }
      a.value = full.texture; b.value = src.texture; pass(out, null);
      r.autoClear = clear;
    },
  };
}
