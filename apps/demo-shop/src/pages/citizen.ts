import { mountSite } from "../site";
import { mountScenario, type ScenarioConfig } from "../scenario";

mountSite("citizen");

const config: ScenarioConfig = {
  "scenario": "citizen",
  "summaryTitle": "Service",
  "actionLabel": "Open citizen account",
  "actionHint": "Confirm your nationality to continue.",
  "unlockedHint": "Nationality confirmed. You can open the account.",
  "verifiedBanner": "Nationality confirmed \u00b7 CNIC not shared",
  "done": {
    "title": "Account opened",
    "body": "Account reference {ref}. Meridian Citizen confirmed your nationality without seeing your CNIC."
  },
  "options": [
    {
      "predicate": "NATIONALITY_PAKISTANI",
      "title": "",
      "detail": "",
      "ask": "Meridian Citizen wants to confirm you are a Pakistani national.",
      "summary": [
        [
          "Service",
          "Resident savings account"
        ],
        [
          "Profit rate",
          "Resident tier"
        ],
        [
          "Monthly fee",
          "Rs 0",
          true
        ]
      ]
    }
  ]
};

mountScenario(config);
