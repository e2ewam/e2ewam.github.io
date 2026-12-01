const VERTEX_SHADER = `
  attribute vec2 position;

  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform sampler2D frame;
  uniform vec2 canvasSize;
  uniform vec2 videoSize;
  uniform float rowOffset;

  void main() {
    // DOM upload without UNPACK_FLIP_Y puts the source's top row at texture y=0.
    // Fragment coordinates instead start at the lower left of the drawing buffer.
    vec2 uv = vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y) / canvasSize;
    uv.y = rowOffset + 0.5 * uv.y;
    float halfTexel = 0.5 / videoSize.y;
    uv.y = clamp(uv.y, rowOffset + halfTexel, rowOffset + 0.5 - halfTexel);
    gl_FragColor = texture2D(frame, uv);
  }
`;

function compile(gl, kind, source) {
  const shader = gl.createShader(kind);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

export function createWebGLRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;

  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

  const geometry = gl.createBuffer();
  const texture = gl.createTexture();
  if (!geometry || !texture) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, 'frame'), 0);
  const canvasSize = gl.getUniformLocation(program, 'canvasSize');
  const videoSize = gl.getUniformLocation(program, 'videoSize');
  const rowOffset = gl.getUniformLocation(program, 'rowOffset');

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.disable(gl.DITHER);
  gl.enable(gl.SCISSOR_TEST);

  function paint(left, width, height, offset, filter) {
    gl.scissor(left, 0, width, height);
    gl.uniform1f(rowOffset, offset);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw(video, x, latentOnLeft) {
    const { videoWidth, videoHeight, readyState } = video;
    if (readyState < 2 || !videoWidth || !videoHeight || gl.isContextLost()) return false;
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    const split = Math.max(0, Math.min(width, Math.round(x)));
    gl.viewport(0, 0, width, height);
    gl.uniform2f(canvasSize, width, height);
    gl.uniform2f(videoSize, videoWidth, videoHeight);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    if (split > 0) paint(0, split, height, latentOnLeft ? 0.5 : 0, latentOnLeft ? gl.NEAREST : gl.LINEAR);
    if (split < width) paint(split, width - split, height, latentOnLeft ? 0 : 0.5, latentOnLeft ? gl.LINEAR : gl.NEAREST);
    return true;
  }

  return { draw };
}
