const fs = require('fs');
const https = require('https');
const path = require('path');

const targetDir = path.join(__dirname, '..', 'public', 'videos');
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const videos = [
  {
    name: 'real-estate-villa.mp4',
    url: 'https://assets.mixkit.co/videos/4074/4074-720.mp4'
  },
  {
    name: 'real-estate-drone.mp4',
    url: 'https://assets.mixkit.co/videos/4076/4076-720.mp4'
  },
  {
    name: 'real-estate-interior.mp4',
    url: 'https://assets.mixkit.co/videos/41487/41487-720.mp4'
  }
];

function download(item) {
  return new Promise((resolve, reject) => {
    const dest = path.join(targetDir, item.name);
    console.log(`Starting download of ${item.name}...`);
    const file = fs.createWriteStream(dest);
    https.get(item.url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        https.get(res.headers.location, (redirectRes) => {
          redirectRes.pipe(file);
          file.on('finish', () => {
            file.close();
            console.log(`Completed ${item.name}`);
            resolve();
          });
        });
      } else {
        res.pipe(file);
        file.on('finish', () => {
          file.close();
          console.log(`Completed ${item.name}`);
          resolve();
        });
      }
    }).on('error', (err) => {
      fs.unlink(dest, () => {});
      console.error(`Error downloading ${item.name}:`, err.message);
      reject(err);
    });
  });
}

(async () => {
  for (const v of videos) {
    await download(v);
  }
  console.log('All real estate videos downloaded successfully!');
})();
