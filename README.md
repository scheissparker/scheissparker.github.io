## Frontend for the scheissparker.nds Instagram account

The frontend of the current version allows users to upload images of incorrectly parked cars.

### How does the program work?

```mermaid
---
config:
  htmlLabels: false
---
flowchart LR
    Submit([Submit a photo]) --> Local([Local model review])

    Local -->|Car detected| Discord([Post in Discord])
    Local -->|No car detected| Cloudflare([Cloudflare Workers fallback])

    Cloudflare -->|Car detected| Discord
    Cloudflare -->|No car detected| OpenRouter([OpenRouter fallback])

    OpenRouter -->|Car detected| Discord
    OpenRouter -->|No car detected| Rejected([No car detected in image])

    Discord --> Share([Share on Instagram])
    Rejected --> Manual([Send image to manual review channel])

    classDef published fill:#163d2d,stroke:#3fb950,color:#eefaf1
    classDef review fill:#3d3016,stroke:#d29922,color:#fff4d6
    classDef discord fill:#252952,stroke:#5865f2,color:#eef0ff

    class Share published
    class Rejected,Manual review
    class Discord discord
```
