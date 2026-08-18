# Development Setup Guide

## Prerequisites
- Node.js 20+
- pnpm 11.9+
- Python 3.11+

## Steps
1. Install monorepo dependencies:
   ```powershell
   pnpm install
   ```
2. Activate virtualenv and run API backend:
   ```powershell
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8765
   ```
3. Run tests:
   ```powershell
   pnpm check
   ```
