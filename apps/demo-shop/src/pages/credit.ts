import { mountSite } from "../site";
import { mountScenario, type ScenarioConfig } from "../scenario";

mountSite("credit");

const config: ScenarioConfig = {
  "scenario": "credit",
  "summaryTitle": "Indicative offer",
  "actionLabel": "Get pre-approved",
  "actionHint": "Confirm your employment to see the offer.",
  "unlockedHint": "Employment confirmed. Get your pre-approval.",
  "verifiedBanner": "Employment confirmed \u00b7 employer not shared",
  "done": {
    "title": "You are pre-approved",
    "body": "Pre-approval {ref} for up to Rs 250,000 at an indicative 18% APR. No employer details were shared."
  },
  "options": [
    {
      "predicate": "EMPLOYMENT_ACTIVE",
      "title": "",
      "detail": "",
      "ask": "Meridian Credit wants to confirm you are currently employed.",
      "summary": [
        [
          "Product",
          "Personal line"
        ],
        [
          "Indicative limit",
          "Rs 250,000"
        ],
        [
          "Indicative APR",
          "18%",
          true
        ]
      ]
    }
  ]
};

mountScenario(config);
