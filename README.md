<div align="center">
    <img src="https://raw.githubusercontent.com/ieenterprises/logo/main/Company%20Logo%203.png" height="100px" alt="ieRide Logo" />
</div>

# ieRide - Full Stack Ride Booking Application

ieRide is a feature-rich hybrid ride-booking web application built using modern web technologies. It provides **user authentication**, **ride booking with fare bidding**, **real-time GPS location tracking**, **Google Maps routing & fare calculation**, **Driver Wallet & commission tracking**, and **real-time rider-driver communication**. The application features a clean, responsive mobile-first interface alongside a desktop preview layout.

---

⭐ **If you found this project helpful or interesting, please consider giving it a star on [GitHub](https://github.com/ieenterprises/ieRide)!** ⭐

---

## 📚 Table of Contents

1. [Tech Stack](#tech-stack)
2. [Features](#features)
3. [Screenshots](#screenshots)
4. [Quick Start](#quick-start)
5. [Environment Variables](#environment-variables)
6. [Deployment (Render Blueprint)](#deployment-render-blueprint)
7. [Contributing](#contributing)
8. [License](#license)

---

## ⚙️ Tech Stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=html,css,js,react,nodejs,express,postgres,mongo,tailwind,docker,npm,git&perline=6" />
</p>

| **Category**       | **Technologies / Tools**                                                      |
| ------------------ | ----------------------------------------------------------------------------- |
| **Frontend**       | React.js, Vite, Tailwind CSS, Google Maps JS SDK, Leaflet fallback, Socket.IO |
| **Backend**        | Node.js, Express.js, PostgreSQL / MongoDB / Local Disk, Socket.IO, Nodemailer |
| **Maps & Routing** | Google Maps JS API, Geocoding API, Places API (New), Routes API               |
| **Authentication** | JWT (JSON Web Token), bcrypt, Email Verification, Password Reset              |
| **Deployment**     | Docker, GitHub Actions (`ghcr.io`), Render Blueprint (`render.yaml`)          |
| **Dev Tools**      | npm, Nodemon, ESLint                                                          |

---

## ✨ Features

### 🔐 Authentication & Authorization

- Secure email/password login with password reveal/hide toggle and form validation
- Email verification and logout functionality
- Forgot and change password support via email reset links
- Role-based access control (**User** and **Driver**)
- Session handling and route protection (unauthorized access is blocked)

### 🧑🏻 User Management

- Edit personal profile details (name, email, phone)
- Ride history tracking and shareable Ride Pass (PNG & PDF with ieRide logo)
- Driver star ratings (1–5) and reviews after ride completion

### 📍 Location & Mapping

- Pickup and destination selection with Google Places address auto-complete
- High-accuracy GPS location pinpointing and live tracking on Google Maps
- Road-network route visualization with distance and ETA calculation

### 🚖 Ride Booking & Fare Bidding

- Supports multiple vehicle types: **Car**, **Bus**, **Auto**, and **Bike**
- Rider fare offer & real-time Driver counter-offers (inDrive-style bidding)
- Live ride status updates: Pending, Accepted, Ongoing, Completed, Cancelled
- Cancellation allowed before OTP verification; locked once OTP is verified and the ride starts

### 💰 Driver Wallet & Commission System

- Tracks driver wallet balance and immutable transaction ledger (`wallet_transactions`)
- Automatic booking fee & 20% platform commission settlement on ride completion
- Configurable debt blocking limit (`-₦5,000` NGN / `-15` International) with instant wallet top-up

### 🔄 Real-Time Updates

- Socket.IO updates for ride requests, live GPS locations, and ride status
- Real-time in-app chat between rider and driver stored with timestamps

---

## 🖼️ Screenshots

<details>
<summary>Authentication</summary>

![User Auth](./Frontend/public/screens/user-auth.png)

</details>

<details>
<summary>Sidebar Navigation</summary>

![Sidebar](./Frontend/public/screens/sidebar.png)

</details>

<details>
<summary>User Module</summary>

![User Module](./Frontend/public/screens/user-module.png)

</details>

<details>
<summary>Driver Module</summary>

![Driver Module](./Frontend/public/screens/captain-module.png)

</details>

---

## ⚡ Quick Start

### 📁 Project Structure

```text
📂 Backend      // Node.js + Express + Socket.IO server
📂 Frontend     // React.js + Vite application
```

### 1. Clone the Repository

```bash
git clone https://github.com/ieenterprises/ieRide.git
cd ieRide
```

### 2. Install Dependencies

#### Frontend

```bash
cd Frontend
npm install
```

#### Backend

```bash
cd ../Backend
npm install
```

### 3. Run the Application

#### Frontend (React + Vite)

```bash
npm run dev
```

#### Backend (Node.js + Express)

```bash
npm run dev
```

### 4. Open the App

- **Frontend**: [http://localhost:5173](http://localhost:5173)
- **Backend**: [http://localhost:3000](http://localhost:3000)

---

## 🌐 Environment Variables

Create `.env` files in both `Frontend/` and `Backend/` directories. `.env.example` files are already present in both folders.

### Frontend `.env`

```env
VITE_SERVER_URL=http://localhost:3000
VITE_ENVIRONMENT=development
VITE_RIDE_TIMEOUT=90000
VITE_GOOGLE_MAPS_API=<your-google-maps-api-key>
```

### Backend `.env`

```env
PORT=3000
SERVER_URL=http://localhost:3000
CLIENT_URL=http://localhost:5173
ENVIRONMENT=development
DATA_BACKEND=local
DATABASE_URL=<your-postgres-connection-string>
MONGODB_DEV_URL=mongodb://127.0.0.1:27017/ieRide
JWT_SECRET=<your-jwt-secret>
GOOGLE_MAPS_API=<your-google-maps-api-key>
MAIL_USER=<your-smtp-user>
MAIL_PASS=<your-smtp-password>
SMTP_HOST=mail.iecloudbase.com
SMTP_PORT=465
SMTP_SECURE=true
```

---

## 🚀 Deployment (Render Blueprint)

1. Add `VITE_GOOGLE_MAPS_API` under **GitHub Repository Settings → Secrets and variables → Actions** so `.github/workflows/build-ieride.yml` builds and pushes `ghcr.io/ieenterprises/ieride:main`.
2. In **Render Dashboard → New → Blueprint**, connect `ieenterprises/ieRide` — `render.yaml` provisions the `ieride-app` Docker service, `ieride-db` PostgreSQL database, and persistent disk.

---

## 🤝 Contributing

We welcome community contributions! To contribute:

1. Star this repository
2. Fork this repository
3. Create a new branch (`git checkout -b feature/YourFeature`)
4. Commit your changes (`git commit -m 'Add your feature description...'`)
5. Push to the branch (`git push origin feature/YourFeature`)
6. Create a Pull Request

---

## 📝 License

This project is licensed under the [MIT License](https://github.com/ieenterprises/ieRide/blob/main/LICENSE).

---

**Ready to contribute? Let’s build something amazing together.**
