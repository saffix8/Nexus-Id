import { mountSite } from "../site";
import { mountScenario, type ScenarioConfig } from "../scenario";

mountSite("marketplace");

const config: ScenarioConfig = {
  "scenario": "marketplace",
  "pickerLabel": "What are you buying?",
  "summaryTitle": "Order summary",
  "actionLabel": "Place order",
  "actionHint": "Verify your age to place the order.",
  "unlockedHint": "Your age is confirmed. You can place the order.",
  "verifiedBanner": "Age verified \u00b7 no personal data shared",
  "done": {
    "title": "Order placed",
    "body": "Order {ref} is confirmed. Meridian never saw your name, date of birth or CNIC."
  },
  "options": [
    {
      "predicate": "AGE_OVER_18",
      "title": "Obsidian Reserve \u00b7 Collector's Edition",
      "detail": "PlayStation 5 \u00b7 rated 18+ \u00b7 Rs 18,999",
      "ask": "Meridian Marketplace wants to confirm you are over 18.",
      "summary": [
        [
          "Obsidian Reserve \u00d7 1",
          "Rs 18,999"
        ],
        [
          "Shipping",
          "Rs 250"
        ],
        [
          "Total",
          "Rs 19,249",
          true
        ]
      ],
      "actionLabel": "Place order \u00b7 Rs 19,249"
    },
    {
      "predicate": "AGE_OVER_21",
      "title": "Skyline Terrace \u00b7 Members' evening",
      "detail": "Rooftop lounge pass \u00b7 21+ \u00b7 Rs 6,500",
      "ask": "Meridian Marketplace wants to confirm you are over 21.",
      "summary": [
        [
          "Evening pass \u00d7 1",
          "Rs 6,500"
        ],
        [
          "Booking fee",
          "Rs 300"
        ],
        [
          "Total",
          "Rs 6,800",
          true
        ]
      ],
      "actionLabel": "Book pass \u00b7 Rs 6,800"
    }
  ]
};

mountScenario(config);
