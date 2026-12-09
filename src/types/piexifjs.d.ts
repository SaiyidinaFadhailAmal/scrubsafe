declare module 'piexifjs' {
  export type ExifTagMap = Record<number, unknown>

  export interface ExifDict {
    '0th'?: ExifTagMap
    Exif?: ExifTagMap
    GPS?: ExifTagMap
    Interop?: ExifTagMap
    '1st'?: ExifTagMap
    thumbnail?: string | null
  }

  export interface PiexifStatic {
    version: string
    dump(exifObj: ExifDict): string
    insert(exifBytes: string, jpegData: string): string
    load(jpegData: string): ExifDict
    remove(jpegData: string): string
    ImageIFD: Record<string, number>
    ExifIFD: Record<string, number>
    GPSIFD: Record<string, number>
    InteropIFD: Record<string, number>
    GPSHelper: {
      degToDmsRational(degFloat: number): [[number, number], [number, number], [number, number]]
      dmsRationalToDeg(
        dmsArray: [[number, number], [number, number], [number, number]],
        ref: 'N' | 'S' | 'E' | 'W' | string,
      ): number
    }
  }

  const piexif: PiexifStatic
  export default piexif
}
