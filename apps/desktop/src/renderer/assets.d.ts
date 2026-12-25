declare module '*.glb' {
  const bytes: Uint8Array<ArrayBuffer>
  export default bytes
}

declare module '*.png' {
  const url: string
  export default url
}
