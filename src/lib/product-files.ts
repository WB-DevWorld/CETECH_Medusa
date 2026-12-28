// Product pictures and documents are published in one place only, the Commerce Bridge's picture store
// (CM-046, agreed by all teams in DonLoft issue 122). Medusa makes an uploaded file public at once, for
// anyone with its address, and without a bucket it stands on one server only. So Medusa Admin takes no
// pictures, PDFs or other files. Lists (CSV), which Medusa's own import sends the same way, still pass.
//
// This file needs no Medusa, so the tests can run it directly.

export const UPLOAD_REFUSED =
  "Files are not uploaded here. Add product pictures and documents in the PIM; they reach the shop by themselves."

export type UploadedFile = { originalname?: unknown; mimetype?: unknown }

/** A list: named .csv, and sent as a type that browsers give a .csv (Windows with Excel says ms-excel). */
export function isList(file: UploadedFile): boolean {
  const type = String(file.mimetype ?? "").split(";")[0].trim().toLowerCase()
  return /\.csv$/i.test(String(file.originalname ?? "").trim()) && ["text/csv", "application/csv", "application/vnd.ms-excel"].includes(type)
}

/** Whether Medusa Admin may take this upload: every file in it is a list. No file at all is refused. */
export function mayUpload(files: readonly UploadedFile[] | undefined): boolean {
  return !!files?.length && files.every(isList)
}
