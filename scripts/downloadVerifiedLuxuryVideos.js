const fs = require('fs');
const https = require('https');
const path = require('path');

const targetDir = path.join(__dirname, '..', 'public', 'videos');
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const videos = [
  {
    name: 'luxury-villa-estate.mp4',
    url: 'https://assets.mixkit.co/videos/47286/47286-720.mp4'
  },
  {
    name: 'luxury-cabana-oasis.mp4',
    url: 'https://assets.mixkit.co/videos/4045/4045-720.mp4'
  },
  {
    name: 'luxury-glass-interior.mp4',
    url: 'https://assets.mixkit.co/videos/3090/3090-720.mp4'
  },
  {
    name: 'modern-architecture-villa.mp4',
    url: 'https://assets.mixkit.co/videos/27543/27543-720.mp4'
  }
];

function download(item) {
  return new Promise((resolve, reject) => {
    const dest = path.join(targetDir, item.name);
    console.log(`Downloading ${item.name} from ${item.url}...`);
    const file = fs.createWriteStream(dest);
    https.get(item.url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        https.get(res.headers.location, (r2) => {
          r2.pipe(file);
          file.on('finish', () => {
            file.close();
            console.log(`Saved ${item.name} (${fs.statSync(dest).size} bytes)`);
            resolve();
          });
        });
      } else {
        res.pipe(file);
        file.on('finish', () => {
          file.close();
          console.log(`Saved ${item.name} (${fs.statSync(dest).size} bytes)`);
          resolve();
        });
      }
    }).on('error', (err) => {
      console.error(`Error downloading ${item.name}:`, err.message);
      reject(err);
    });
  });
}

(async () => {
  for (const v of videos) {
    await download(v);
  }
  // Clean up temporary thumbs directory
  const thumbDir = path.join(__dirname, 'thumbs');
  if (fs.existsSync(thumbDir)) {
    fs.rmSync(thumbDir, { recursive: true, force: true });
  }
  console.log('All verified luxury property videos downloaded!');
})();
