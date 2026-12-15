const FOLDER_ID = "14qf_YbNkzXQeTHNZQ9ZfH6mTos-_1QWc";

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const folder = DriveApp.getFolderById(FOLDER_ID);

    // Agar message bheja gaya hai
    if (data.action === "message") {
      const msgObj = {
        id: "msg_" + Date.now(),
        text: data.text || "",
        sender: data.sender || "Gulafsana",
        time: Date.now()
      };
      const fileName = "msg_" + msgObj.id + ".json";
      const blob = Utilities.newBlob(JSON.stringify(msgObj), "application/json", fileName);
      const file = folder.createFile(blob);

      return ContentService
        .createTextOutput(JSON.stringify({ status: "ok", id: file.getId(), message: msgObj }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // Warna normal media file upload
    const decoded = Utilities.base64Decode(data.base64);
    const blob = Utilities.newBlob(
      decoded,
      data.mimeType || "application/octet-stream",
      data.filename || "uploaded_file"
    );
    const file = folder.createFile(blob);

    return ContentService
      .createTextOutput(JSON.stringify({ status: "ok", id: file.getId(), name: file.getName() }))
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
    const items = [];
    const photos = [];
    const messages = [];

    while (files.hasNext()) {
      const file = files.next();
      const mime = (file.getMimeType() || "").toLowerCase();
      const name = (file.getName() || "").toLowerCase();
      const id = file.getId();

      // Saved messages padhne ke liye
      if (name.startsWith("msg_") && name.endsWith(".json")) {
        try {
          const parsed = JSON.parse(file.getBlob().getDataAsString("UTF-8"));
          messages.push({
            id: parsed.id || id,
            text: parsed.text || "",
            sender: parsed.sender || "Gulafsana",
            time: parsed.time || file.getDateCreated().getTime()
          });
        } catch (ignore) {}
        continue;
      }

      let type = null;
      if (mime.startsWith("image/") || /\.(jpg|jpeg|png|gif|webp|bmp|heic)$/.test(name)) {
        type = "image";
      } else if (mime.startsWith("video/") || /\.(mp4|mov|mkv|webm|avi|3gp)$/.test(name)) {
        type = "video";
      } else if (mime.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|opus)$/.test(name)) {
        type = "audio";
      }

      if (type) {
        const entry = {
          id: id,
          type: type,
          mime: mime,
          name: file.getName(),
          date: file.getDateCreated().getTime(),
          thumbUrl: "https://drive.google.com/thumbnail?id=" + id + "&sz=w1000",
          previewUrl: "https://drive.google.com/file/d/" + id + "/preview",
          viewUrl: "https://drive.google.com/file/d/" + id + "/view"
        };
        items.push(entry);
        if (type === "image") photos.push(entry);
      }
    }

    items.sort((a, b) => b.date - a.date);
    photos.sort((a, b) => b.date - a.date);
    messages.sort((a, b) => b.time - a.time);

    return ContentService
      .createTextOutput(JSON.stringify({
        status: "ok",
        items: items,
        photos: photos,
        messages: messages
      }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: "error", message: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
