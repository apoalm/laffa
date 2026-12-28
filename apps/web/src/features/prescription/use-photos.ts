import { type PhotoUpload, usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { useState } from 'react'

type Place = 0 | 1 | 2

/** One to three photos of a prescription. `first` are those of an old one that is sent again. */
export function usePhotos(first: readonly string[]) {
  const [paths, setPaths] = useState<readonly (string | null)[]>([first[0] ?? null, first[1] ?? null, first[2] ?? null])
  const optionsOf = (place: Place) => ({
    kinds: ['prescription' as const],
    hasPaths: (first[place] ?? null) !== null,
    onChange: (next: string[] | null) => setPaths((old) => old.map((path, index) => (index === place ? (next?.[0] ?? null) : path))),
  })
  const uploads: PhotoUpload[] = [usePhotoUpload(optionsOf(0)), usePhotoUpload(optionsOf(1)), usePhotoUpload(optionsOf(2))]
  return {
    places: uploads.map((upload, place) => ({ upload, path: paths[place] ?? null })),
    paths: paths.filter((path) => path !== null),
    isUploading: uploads.some(({ status }) => status === 'running'),
    /** It says so itself. Nobody finds out later that a photo did not come along. */
    hasFailed: uploads.some(({ status }) => status === 'failed'),
  }
}

export type Photos = ReturnType<typeof usePhotos>
