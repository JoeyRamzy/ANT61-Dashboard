# ANT61 Beacon Mission Control Dashboard

Author: Joseph Mathew Ramirez  
Created At: 19/12/2026  
Last Updated: 30/12/2026

## Overview

The **Beacon Mission Control Dashboard** is a web application developed as part of the ANT61 Web Stream Internship Test Task.

The project aims to provide mission operators with a clear and accessible overview of a spacecraft's current system state by presenting telemetry data received from its Beacon devices.

Rather than displaying raw telemetry alone, the dashboard organises system information into an interface that helps operators monitor conditions, identify potential abnormalities and understand the status of incoming and outgoing messages.

The application is built using **React and TypeScript** and connects to the provided Beacon API through a backend server.

### Key Features

- **Live Telemetry Monitoring:** Displays incoming Beacon telemetry and updates as new data becomes available.
- **Beacon Overview:** Provides an overview of available Beacons, including their status and location.
- **Telemetry Warnings:** Highlights abnormal telemetry readings using visual warning indicators.
- **Message History:** Displays upstream and downstream messages, with filtering to help operators navigate message records.
- **Message Operations:** Provides an interface for interacting with the system and sending supported operations.
- **Notifications:** Highlights incoming messages and helps operators keep track of unseen messages.
- **Customisable Settings:** Allows operators to adjust dashboard preferences and display settings.

---

## Running the Application

The application consists of two parts:

1. **Backend** - Handles communication with the Beacon API and provides data to the frontend.
2. **Frontend** - Displays the mission control dashboard in the browser.

Both servers must be running simultaneously for the dashboard to function correctly.

### Prerequisites

Before running the application, ensure you have installed:

- [Node.js](https://nodejs.org/) and npm.
- The project source code on your local machine.
- A valid ANT61 API key and the required environment configuration.

### 1. Environment Configuration

The backend requires an ANT61 API key to authenticate with the Beacon API.

For security reasons, the actual `.env` file is excluded from this repository and is not committed to GitHub. An `.env.example` file is provided in the project root as a configuration template.

Before starting the application:

1. Navigate to the project's root directory.
2. Create a copy of `.env.example`.
3. Rename the copied file to `.env`.
4. Open `.env` and provide your own ANT61 API key.

The configuration should follow this format:

```env
ANT61_API_KEY=your_api_key_here
FRONTEND_URL=http://localhost:5173
```

Replace `your_api_key_here` with a valid ANT61 API key.

**Important:** Keep your `.env` file private and never commit it to GitHub. Anyone setting up the project must create their own `.env` file and provide their own API credentials.

### 2. Start the Backend

Open a terminal at the project's root directory.

Navigate to the backend folder:

```bash
cd backend
```

If this is the first time running the backend, install its dependencies:

```bash
npm install
```

Start the backend server:

```bash
node server.js
```

The backend will run at:

```text
http://localhost:3001
```

Keep this terminal running while using the application.

### 3. Start the Frontend

Open a **separate terminal** at the project's root directory.

Navigate to the frontend folder:

```bash
cd frontend
```

If this is the first time running the frontend, install its dependencies:

```bash
npm install
```

Start the frontend development server:

```bash
npm run dev
```

Keep this terminal running while using the application.

### 4. Open the Dashboard

Once both servers are running, the frontend terminal will display a local development URL, typically:

```text
http://localhost:5173/
```

Open the URL in your browser to access the Beacon Mission Control Dashboard.

The dashboard should now be running and receiving data through the backend server.

---

## Notes

- The backend and frontend must both be running for the dashboard to function correctly.
- Closing either terminal will stop its respective server.
- The frontend is served using Vite's development server.
- The backend communicates with the ANT61 Beacon API and provides data to the frontend.
- The backend loads the `.env` file from the project root, so it does not need to be placed inside the `backend` folder.
- API credentials should never be exposed through frontend environment variables or committed to the public repository.