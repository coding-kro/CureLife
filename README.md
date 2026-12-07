# 🏥 CureLife — Healthcare & Appointment Booking Platform

**CureLife** is a full-stack healthcare appointment booking platform built with the MERN stack. It connects patients with doctors and healthcare services through an intuitive interface, secure authentication, and streamlined appointment management.

Patients can explore doctors and services, book appointments, manage their bookings, and make online payments. Doctors can manage their profiles and appointments, while administrators manage healthcare services and service appointments.

---

## ✨ Features

### 👤 Patient Portal
- Patient registration and login using custom JWT authentication.
- Secure authentication with HTTP-only cookies.
- Browse available doctors and healthcare services.
- Book doctor appointments and service appointments.
- Online payments through Razorpay.
- Cash payment option.
- View personal appointment history.
- Cancel and reschedule eligible appointments.
- Persistent login sessions.

### 👨‍⚕️ Doctor Dashboard
- Secure doctor login using JWT authentication.
- Manage doctor profile information.
- Update availability and schedules.
- View assigned appointments.
- Manage appointment statuses.

### 🛡️ Admin Dashboard
- Secure administrator authentication.
- Manage doctors and healthcare services.
- View and manage service appointments.
- Update appointment statuses.
- Manage service availability, schedules, and pricing.
- View dashboard statistics.

### 💳 Payment Integration
- Razorpay payment gateway integration.
- Server-side payment verification.
- Payment signature verification.
- Support for online and cash payments.
- Payment status management.

### 🔐 Security
- Custom JWT-based authentication.
- HTTP-only cookies for patient and admin sessions.
- Bcrypt password hashing.
- Role-based authorization.
- Protected API routes.
- CORS configuration with credentials.
- Server-side payment verification.

---

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, Vite, Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT, bcrypt, HTTP-only Cookies |
| Payments | Razorpay |
| Image Storage | Cloudinary |
| API Communication | Fetch API, Axios |
| Routing | React Router |
| Notifications | React Hot Toast, React Toastify |
| Icons | Lucide React, React Icons |
| Deployment | Vercel, Render |

---

## 🌐 Live Preview

**[🚀 Visit CureLife – Live Demo](https://curelife-theta.vercel.app/)**

Explore the live CureLife healthcare appointment booking platform.

## 📸 Screenshots

<table>
  <tr>
    <td width="50%">
      <img  width="1520" height="746" alt="CureLife Home Page" src="https://github.com/user-attachments/assets/14925ef5-e56b-4921-9beb-243345d0b03d" />
      <p align="center"><b>Home Page</b></p>
    </td>
    <td width="50%">
      <img width="1520" height="746" alt="Doctors Page" src="https://github.com/user-attachments/assets/d147f5ca-5dfe-4b84-a0d1-7d68a823d306" />
      <p align="center"><b>Doctors Page</b></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img width="1521" height="742" alt="Appointment Booking" src="https://github.com/user-attachments/assets/0da5b26d-7074-415c-8b85-85db9d3d4c83" />
      <p align="center"><b>Appointment Booking</b></p>
    </td>
    <td width="50%">
      <img width="1519" height="742" alt="Admin Page" src="https://github.com/user-attachments/assets/2b0c15aa-ab86-49cc-b752-6c96290f387e" />
      <p align="center"><b>Admin Page</b></p>
    </td>
  </tr>
  <tr>
    <td width="50%">  
      <img width="1518" height="748" alt="image" src="https://github.com/user-attachments/assets/2f3e69e6-5ba4-43ce-ada9-832bd6969b32" />
      <p align="center"><b>Doctor Dashboard</b></p>
    </td>
    <td width="50%">
      <img width="1517" height="745" alt="image" src="https://github.com/user-attachments/assets/7fcfadaf-7f4d-4d60-8c01-f9e9b011fa58" />
      <p align="center"><b>Patient Dashboard</b></p>
    </td>
  </tr>
</table>

## 🏗️ Project Structure

```text
CureLife/
│
├── backend/
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── middlewares/
│       ├── models/
│       ├── routes/
│       └── app.js
│
├── frontend/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── pages/
│       ├── doctor/
│       ├── App.jsx
│       └── main.jsx
│
└── admin/
    └── src/
        ├── assets/
        ├── components/
        ├── pages/
        └── ...
```

---

## ⚙️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/coding-kro/CureLife.git
cd CureLife
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend directory:

```env
PORT=3000
NODE_ENV=development

MONGO_URI=your_mongodb_connection_string

CLIENT_URL=http://localhost:5174
ADMIN_URL=http://localhost:5173

PATIENT_JWT_SECRET=your_patient_jwt_secret
ADMIN_JWT_SECRET=your_admin_jwt_secret
JWT_SECRET=your_doctor_jwt_secret

CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
```

Start the backend:

```bash
npm run dev
```

Backend runs at:

```text
http://localhost:3000
```

### 3. Patient Frontend Setup

Open a new terminal:

```bash
cd frontend
npm install
```

Create a `.env` file:

```env
VITE_API_URL=http://localhost:3000
```

Start the frontend:

```bash
npm run dev
```

### 4. Admin Frontend Setup

Open another terminal:

```bash
cd admin
npm install
```

Create a `.env` file:

```env
VITE_API_URL=http://localhost:3000
```

Start the admin dashboard:

```bash
npm run dev
```

> **Note:** The patient frontend and admin frontend use separate Vite development ports. Adjust the configured ports and backend CORS origins if your local setup differs.

---

## 🔑 Environment Variables

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB database connection |
| `PATIENT_JWT_SECRET` | Patient authentication |
| `ADMIN_JWT_SECRET` | Admin authentication |
| `JWT_SECRET` | Doctor authentication |
| `CLIENT_URL` | Patient frontend origin |
| `ADMIN_URL` | Admin frontend origin |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `RAZORPAY_KEY_ID` | Razorpay public key ID |
| `RAZORPAY_KEY_SECRET` | Razorpay secret key |
| `VITE_API_URL` | Backend API base URL |

**Important:** Never commit `.env` files or expose private API keys and JWT secrets on GitHub.

---

## 🔄 Authentication Architecture

CureLife uses separate authentication flows for its three user roles.

| User Role | Authentication | Token Storage |
|---|---|---|
| Patient | Custom JWT | HTTP-only cookie |
| Doctor | Custom JWT | Browser localStorage |
| Admin | Custom JWT | HTTP-only cookie |

The backend verifies authentication and authorization before allowing access to protected resources.

---

## 🌐 Deployment

The application uses separate deployments for its backend, patient frontend, and admin dashboard.

| Application | Platform |
|---|---|
| Backend API | Render |
| Patient Frontend | Vercel |
| Admin Dashboard | Vercel |
| Database | MongoDB Atlas |
| Image Storage | Cloudinary |

---

## 📚 What I Learned

Building CureLife helped me gain practical experience with:

- Developing a full-stack MERN application.
- Designing RESTful APIs using Express.js.
- Implementing custom JWT authentication and role-based authorization.
- Managing secure HTTP-only cookie sessions.
- Integrating Razorpay and verifying payments on the backend.
- Working with MongoDB relationships and appointment data.
- Managing doctor availability and appointment scheduling.
- Handling file uploads using Cloudinary.
- Deploying frontend and backend applications.
- Debugging real-world production issues involving CORS, authentication, and environment variables.

---

## 👨‍💻 Developer

**Mohit Kumar**

- Portfolio: [mohit-portfolio](https://mohit-portfolio-blue-eight.vercel.app/)
- GitHub: [@coding-kro](https://github.com/coding-kro)
- LinkedIn: [Mohit Kumar](https://www.linkedin.com/in/mohit-kumar16/)

---

⭐ If you find this project interesting, consider giving the repository a star!

**Built with ❤️ using the MERN Stack.**
