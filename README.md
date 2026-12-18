# Roll Call: QR Attendance System

Roll Call is a browser-based attendance system for classrooms. Each student gets a
unique QR code, and the teacher marks attendance by scanning it with a device camera.
The app is built with plain HTML, CSS and JavaScript and runs without a backend.

## Live demo

https://lakshayjain192007-hub.github.io/roll-call-qr-attendance/

## Features

- Add students with name, roll number and class or section
- Generates a unique QR code for every student, downloadable as a PNG
- Start a session by subject, class, date and time
- Live camera scanner that marks a student present on scan
- Manual marking and unmarking from the present list, as a fallback
- Dashboard with students enrolled, sessions held and students marked present today
- Reports page with filters by class and date range, plus attendance percentages
- Export attendance as CSV
- Backup and restore all data as JSON

## How it works

1. Add students on the Students page. Each one is stored with a random unique token.
2. The QR code encodes that token, not the student's personal details.
3. Start a session and scan codes. The app matches the token to a student and records
   the time.
4. Open Reports to filter, check percentages and export.

## Project structure

- `index.html`: page layout
- `style.css`: styling
- `script.js`: app logic, QR generation, scanning and storage

## Tech stack

- HTML, CSS and vanilla JavaScript
- [html5-qrcode](https://github.com/mebjas/html5-qrcode) for camera scanning
- [qrcodejs](https://github.com/davidshimjs/qrcodejs) for QR generation
- Browser localStorage for data storage

## Run it locally

Download or clone the repo, then serve it on localhost:

```bash
git clone https://github.com/lakshayjain192007-hub/roll-call-qr-attendance.git
cd roll-call-qr-attendance
python -m http.server 8000
```

Open http://localhost:8000 in your browser.

The camera only works on a secure page, so use `https` (for example GitHub Pages)
or `localhost`. Opening the file directly may block camera access.

## Limitations

- Data is stored in the browser only. Clearing site data erases it, so use
  Backup JSON regularly.
- An internet connection is needed to load the QR libraries and fonts.
- There is no multi-user login or central database.

## Context

Built as a 2nd year B.Tech CSE mini project.

## Authors

- Lakshay Jain 
