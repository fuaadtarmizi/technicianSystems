# 🛠️ Utopia Service Portal — Operations System + AI Assistant

A simplified internal operations system for managing service workflows, built as part of a technical assessment.

---

## 🚀 Overview

This system simulates a real-world service operations platform used to manage:

**Order Creation → Technician Assignment → Job Completion → Performance Monitoring → AI Insights**

The focus of this project is not just UI, but **system design, data flow, and practical AI integration**.

---

## 📦 Features

### 🔹 1. Admin Portal

- Create new service orders
- Assign technicians
- View and manage order list
- Track job status
- Send WhatsApp notification to technician (deep link)

---

### 🔹 2. Technician Portal

- View assigned jobs (mobile-friendly UI)
- Submit service reports
- Add work details and extra charges
- Mark job as completed
- Send WhatsApp feedback message to customer

---

### 🔹 3. KPI Dashboard (Manager)

- Technician leaderboard
- Jobs completed per technician
- Total revenue tracking
- Filters:
  - All Time
  - Last Month
  - Last 7 Days

- Clean visualisation using cards and tables

---

### 🔹 4. AI Operations Assistant

A logic-based assistant that allows managers to query operational data.

Supported queries include:

- Who is the top technician this week?
- How many jobs are still pending?
- What is the total revenue this month?
- Show technician performance summary
- Jobs completed in the last 7 days

---

### 🔹 5. AI Workflow Supervisor (Advanced)

A rule-based system that flags potential operational issues:

- Final amount significantly higher than quoted price
- Job marked as completed without uploaded photos

Provides structured alerts for better operational monitoring.

---

## 🎭 Role-Based System

Authentication is simplified using a **mock role selector** (as per requirement):

- **Admin** → Manage orders and assignments
- **Technician** → Complete jobs and submit reports
- **Manager** → View KPI dashboard and AI insights

No real authentication is implemented.

---

## 🧰 Tech Stack

- **Frontend:** Next.js (App Router)
- **Styling:** Tailwind CSS
- **Backend / Database:** Supabase
- **Storage:** Supabase Storage (simplified usage)
- **Deployment:** Vercel-ready

---

## 🏗️ Architecture Decisions

### 1. Supabase as Backend

Supabase is used for:

- storing orders and service completion data
- simplifying backend setup without building a custom server

---

### 2. Simplified Workflow

A lightweight workflow is implemented:

**New → In Progress → Job Done**

This captures the essential lifecycle without unnecessary complexity.

---

### 3. WhatsApp Integration

Implemented using **deep-link URLs**:

- no external API required
- avoids cost and setup complexity
- suitable for assessment environment

---

### 4. AI Design (Key Decision)

Instead of using external AI APIs, a **logic-based approach** is used:

- User queries are matched against predefined patterns
- Controlled Supabase queries retrieve relevant data
- Responses are formatted into human-readable output

This ensures:

- predictable results
- no unrestricted database access
- alignment with assessment requirements

---

### 5. Workflow Supervisor Design

Implemented using **rule-based detection**:

- checks completed jobs for anomalies
- flags suspicious or incomplete records
- avoids black-box AI behaviour

---

## 📊 Data Handling

- Aggregation used for KPI calculations (count, sum, grouping)
- Time-based filtering for weekly/monthly insights
- Structured queries ensure efficient data retrieval

---

## ⚠️ Challenges & Assumptions

### Challenges

- Designing a clean workflow across multiple roles
- Implementing AI logic without relying on external APIs
- Structuring meaningful KPI aggregation

---

### Assumptions

- Simplified job states
- Limited AI query patterns
- File upload handling is simplified
- No real authentication required

---

## 🚫 Limitations

- AI assistant supports only predefined queries
- WhatsApp notifications require manual send (deep link)
- No real authentication system
- No real-time updates

---

## 🔮 Future Improvements

- Implement full authentication (Supabase Auth)
- Integrate WhatsApp Business API for automation
- Expand AI capabilities with NLP
- Add real-time notifications
- Improve file upload validation
- Advanced analytics and charting

---

## 📦 Deployment

This project is ready to be deployed on:

- Vercel (recommended)
- Netlify / Firebase (alternative)

---

## 📌 Summary

This project demonstrates:

- real-world workflow design
- structured data processing
- clean and practical UI/UX
- explainable AI integration

The goal is to build not just a functional system, but a **thoughtful and scalable solution**.
