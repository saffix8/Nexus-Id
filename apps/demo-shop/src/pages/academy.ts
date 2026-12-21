import { mountSite } from "../site";
import { mountScenario, type ScenarioConfig } from "../scenario";

mountSite("academy");

const config: ScenarioConfig = {
  "scenario": "academy",
  "summaryTitle": "Application",
  "actionLabel": "Submit application",
  "actionHint": "Confirm your degree to submit the application.",
  "unlockedHint": "Degree confirmed. You can submit your application.",
  "verifiedBanner": "Degree confirmed \u00b7 no transcript shared",
  "done": {
    "title": "Application submitted",
    "body": "Reference {ref}. Meridian Academy confirmed your eligibility without seeing your degree, grades or institution."
  },
  "options": [
    {
      "predicate": "DEGREE_BACHELOR_OR_HIGHER",
      "title": "",
      "detail": "",
      "ask": "Meridian Academy wants to confirm you hold a bachelor's degree or higher.",
      "summary": [
        [
          "Programme",
          "MSc Data & Society"
        ],
        [
          "Intake",
          "September 2027"
        ],
        [
          "Application fee",
          "Waived for verified applicants",
          true
        ]
      ]
    }
  ]
};

mountScenario(config);
