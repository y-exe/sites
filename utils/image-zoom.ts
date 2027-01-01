export const createImageZoom = () => {
  const state = { scale: 1, x: 0, y: 0 }
  // パンは自由 (画像の端にクランプしない)。scale のみ 1〜4 に制限
  const measure = (_viewWidth: number, _viewHeight: number, _imageWidth: number, _imageHeight: number) => {}
  const zoom = (scale: number, x = 0, y = 0) => {
    const next = Math.max(1, Math.min(4, scale)),
      ratio = next / state.scale
    state.x = x - (x - state.x) * ratio
    state.y = y - (y - state.y) * ratio
    state.scale = next
  }
  const pan = (x: number, y: number) => {
    state.x = x
    state.y = y
  }
  const reset = () => {
    state.scale = 1
    state.x = 0
    state.y = 0
  }
  return { state, measure, zoom, pan, reset }
}
