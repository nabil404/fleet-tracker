/** Where the browser finds a driver's photo. `v` changes with the photo, so it may be cached. */
export const photoUrl = (driver: { id: string; photoFileId: string | null }) =>
  driver.photoFileId && `/api/v1/drivers/${driver.id}/photo?v=${driver.photoFileId}`;
