export function position() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Location is unavailable.')); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      resolve({ lat: +coords.latitude.toFixed(5), lng: +coords.longitude.toFixed(5) });
    }, reject, { timeout: 12000, maximumAge: 0 });
  });
}

export async function nearby(location, accessCode, signal) {
  const response = await fetch('/api/places/nearby', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(accessCode ? { Authorization: 'Bearer ' + accessCode } : {}) },
    body: JSON.stringify({ lat: +location.lat.toFixed(3), lng: +location.lng.toFixed(3) }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Nearby suggestions are unavailable. Enter a name manually.');
  return result.places;
}

let leaflet;
export function drawMap(container, pins) {
  leaflet ||= Promise.all([
    new Promise((resolve, reject) => {
      const style = document.createElement('link');
      style.rel = 'stylesheet'; style.href = 'vendor/leaflet/leaflet.css';
      style.onload = resolve;
      style.onerror = () => { style.remove(); reject(new Error('Map styles are unavailable.')); };
      document.head.append(style);
    }),
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'vendor/leaflet/leaflet.js';
      script.onload = () => resolve(window.L);
      script.onerror = () => { script.remove(); reject(new Error('Map library is unavailable.')); };
      document.head.append(script);
    }),
  ]).then(([, L]) => L).catch((error) => { leaflet = null; throw error; });
  return leaflet.then((L) => {
    if (!container.isConnected) return null;
    const map = L.map(container, { scrollWheelZoom: false });
    const points = pins.map(({ lat, lng }) => [lat, lng]);
    if (points.length === 1) map.setView(points[0], 15);
    else map.fitBounds(points, { padding: [25, 25], maxZoom: 16 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    }).addTo(map);
    pins.forEach((pin, i) => {
      const label = document.createElement('span');
      label.textContent = pin.place;
      L.circleMarker(points[i], { radius: 8, weight: 2, color: '#983219', fillColor: '#e4572e', fillOpacity: 0.9 })
        .addTo(map).bindPopup(label);
    });
    return map;
  });
}
