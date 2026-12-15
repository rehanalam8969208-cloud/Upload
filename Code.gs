const FOLDER_ID = "14qf_YbNkzXQeTHNZQ9ZfH6mTos-_1QWc";

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const decoded = Utilities.base64Decode(data.base64);
    const blob = Utilities.newBlob(
      decoded,
      data.mimeType || "application/octet-stream",
      data.filename || "uploaded_file"
    );

    const folder = DriveApp.getFolderById(FOLDER_ID);
    const file = folder.createFile(blob);

    return ContentService
      .createTextOutput(JSON.stringify({ status: "ok", name: file.getName() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: "error", message: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const files = folder.getFiles();
    const photos = [];

    while (files.hasNext()) {
      const file = files.next();
      const mime = file.getMimeType() || "";
      if (mime.startsWith("image/")) {
        photos.push({
          id: file.getId(),
          name: file.getName(),
          date: file.getDateCreated().getTime(),
          thumbUrl: "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w600",
          viewUrl: "https://drive.google.com/file/d/" + file.getId() + "/view"
        });
      }
    }

    photos.sort((a, b) => b.date - a.date);

    return ContentService
      .createTextOutput(JSON.stringify({ status: "ok", photos: photos }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: "error", message: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
