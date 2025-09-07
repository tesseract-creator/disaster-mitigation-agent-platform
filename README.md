# Full-Stack TypeScript Application

This is a full-stack TypeScript application using React, tRPC, Prisma, and TanStack Router. The application is containerized using Docker.

## Prerequisites

- [Docker](https://www.docker.com/get-started)
- [pnpm](https://pnpm.io/installation)

## Getting Started

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    cd <repository-name>
    ```

2.  **Install dependencies for IDE support:**

    This project runs inside Docker containers, and dependencies are installed within the container. However, for your IDE (like VS Code) to recognize the installed packages and provide features like autocompletion and type-checking without showing "red underlines" on imports, you need to install the dependencies on your host machine as well.

    ```bash
    pnpm install
    ```

    This will create a `node_modules` directory on your local machine that your IDE can use. This directory is ignored by the Docker container, so it won't interfere with the containerized setup.

3.  **Run the application:**

    The application is managed via scripts. To start the development environment, run:

    ```bash
    ./scripts/run
    ```

    This will build and start the Docker containers. The application will be available at `http://localhost:8000`.

4.  **Stopping the application:**

    To stop the Docker containers, run:
    ```bash
    ./scripts/stop
    
## Emergency Onboarding UI

- A new onboarding flow for emergency response and disaster preparedness is available at:
  - Route: `/emergency-onboarding`
  - Purpose: Provision AI agents, connect real-time data sources (weather, CAP alerts, social signals, mapping, etc.), configure comms channels (SMS, email, Slack, radio gateway), and set safety guardrails prior to launch.
- This is a frontend-only wizard; final submission currently navigates to `/dashboard` and can be wired to your provisioning API later.

## Database schema for Emergency Onboarding

- New Prisma model: `EmergencyOnboarding` (table `emergency_onboarding`) captures all fields from the onboarding wizard.
- To apply the schema to your database:
  - Generate client: `pnpm prisma generate`
  - Apply schema (dev): `pnpm db:push` or create a migration with `pnpm db:generate`
  - The new table is additive and does not modify any existing models.
