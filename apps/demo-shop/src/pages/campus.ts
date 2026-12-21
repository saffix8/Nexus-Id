import { mountSite } from "../site";
import { mountScenario, type ScenarioConfig } from "../scenario";

mountSite("campus");

const config: ScenarioConfig = {
  "scenario": "campus",
  "summaryTitle": "Your offer",
  "actionLabel": "Activate student pricing",
  "actionHint": "Confirm your enrollment to activate the discount.",
  "unlockedHint": "Enrollment confirmed. Activate your discount.",
  "verifiedBanner": "Enrollment confirmed \u00b7 identity not shared",
  "done": {
    "title": "Student pricing active",
    "body": "Discount code {ref} is yours for 30 days. Meridian Campus never learned who you are."
  },
  "options": [
    {
      "predicate": "ENROLLED_CURRENT",
      "title": "",
      "detail": "",
      "ask": "Meridian Campus wants to confirm you are currently enrolled.",
      "summary": [
        [
          "Annual transit pass",
          "Rs 12,000"
        ],
        [
          "Student discount",
          "\u2212 35%"
        ],
        [
          "You pay",
          "Rs 7,800",
          true
        ]
      ]
    }
  ]
};

mountScenario(config);
