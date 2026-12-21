const status = document.getElementById('location-status')

function fill({ latitude, longitude }, source) {
  // Five decimal places is about one metre.
  document.getElementById('latitude').value = latitude.toFixed(5)
  document.getElementById('longitude').value = longitude.toFixed(5)
  status.textContent = `Coordinates added from ${source}. Check they are right before you continue.`
}

document.getElementById('use-device').addEventListener('click', () => {
  if (!navigator.geolocation) {
    status.textContent = 'Your browser cannot share your location. Enter the coordinates instead.'
    return
  }
  status.textContent = 'Finding your location…'
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => fill(coords, 'your device'),
    (error) => {
      status.textContent =
        error.code === error.PERMISSION_DENIED
          ? 'Location access is blocked. Allow it in your browser settings, or enter the coordinates.'
          : 'Your location could not be found. Try again, or enter the coordinates.'
    },
    { enableHighAccuracy: true, timeout: 15_000 },
  )
})

document.getElementById('photo').addEventListener('change', async ({ target }) => {
  const file = target.files[0]
  if (!file) return
  status.textContent = 'Reading the photo…'
  let gps
  try {
    gps = (await window.ExifReader.load(file, { expanded: true, length: 128 * 1024 })).gps
  } catch {
    // Not an image, or no metadata: same outcome for the user as a photo without a location.
  }
  // The user may have picked another file while this one was being read.
  if (target.files[0] !== file) return
  if (Number.isFinite(gps?.Latitude) && Number.isFinite(gps?.Longitude)) {
    fill({ latitude: gps.Latitude, longitude: gps.Longitude }, 'your photo')
  } else {
    status.textContent = 'This photo has no location saved in it. Try another photo, or enter the coordinates.'
  }
})

document.getElementById('find-location').hidden = false
