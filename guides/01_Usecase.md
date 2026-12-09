# The Use Case: Multi-Agent Travel Planning

In this workshop you build a **multi-agent travel planning system**. Specialist agents each own one part of planning a trip. An orchestrator agent coordinates them, so that a complete trip plan comes back from a single conversation.

---

## Table of Contents

- [What you are building](#what-you-are-building)
- [The agents](#the-agents)

---

## What you are building

A multi-agent travel planner, organized like a travel agency:

- **The problem:** a trip plan needs flights, hotels, restaurants, attractions, and weather, and no single source covers all of them.
- **Specialist agents:** each one owns one domain and one data source.
- **An orchestrator agent:** takes the traveler's request, picks the specialists it needs, and combines their answers into a day-by-day itinerary with a full budget.

<div align="center">
  <img src="./img/use-case.png" alt="Travel planning use case" width="50%" style="box-shadow: 0 4px 8px rgb(0,200,130); border-radius: 8px;">
</div>

Along the way you use every main Agent Mesh building block:

- Connectors to a database and an MCP server
- A custom toolset
- An external agent connected over A2A
- Peer delegation between agents
- A workflow

---

## The agents

| Agent | How it is built | Role |
|---|---|---|
| **FlightSearchAgent** | PostgreSQL connector | Searches a database of 350+ airports, 300+ airlines, and 14,000+ routes for direct and connecting flights |
| **HotelSearchAgent** | PostgreSQL connector | Searches 700+ hotels worldwide with star ratings, room types, and pricing |
| **LocalExperiencesAgent** | MCP connector | Finds restaurants and attractions using live data from the Foursquare Places API |
| **WeatherAdvisorAgent** | External A2A agent | A LangChain agent that fetches live forecasts from Open-Meteo and recommends what to pack |
| **TravelOrchestratorAgent** | Custom toolset and peer delegation | Routes each request to the right specialists or to TravelPlanningWorkflow, then uses the `compile_itinerary` and `calculate_budget` tools to produce the final plan |

The system also includes **TravelPlanningWorkflow**, a workflow that runs the flight, hotel, and local experience searches in parallel, then compiles the itinerary and calculates the budget in a fixed sequence.

All communication between the agents, the workflow, and the tools runs over the Solace event broker.

---
Section complete! Close this file and return to the Workshop Tracker to continue.
