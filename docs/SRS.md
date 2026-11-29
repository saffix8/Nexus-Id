|  | **Air University, Islamabad** |
| --- | --- |

Software Requirement Specification & Software Design Specification Document 
(SRS & SDS DOCUMENT)

For

**NexusID**

Version 2.0

***By***

	**Khuzaifa Baseer****      ****2****32061**

**Hussain Abdullah****     ****2****31999**

**Safi Ur Rehman****      ****2****31987**

***Supervisor***
**Ms. Seemab Khan**

***Bachelor of Science in Software Engineering (20******23******-20******27******)***

# Revision History

| Date | Reason for Changes / Reviewer Comments | Version |
| --- | --- | --- |
| 23rd November, 2026 | Class diagram is not readable. Sequence diagrams are invisible. Algorithms are not part of document. This document includes pseudocode but it is not in template | 2.0 |

# Application Evaluation and Review History

| Comments by Committee | Action Taken |
| --- | --- |
| The project scope is limited. This does not qualify as an FYP project. It is suggested to increase the scope | 1. Addressed the original scope limitation by expanding the system beyond its initial two-component architecture, consisting of the mobile application and browser extension, to include a role-based web portal as a third core component. The portal provides separate dashboards for End Users and Service Providers. 2. Implemented a functional credential revocation mechanism supported by a dedicated revocation registry. 3. Replaced the single hardcoded Mock Issuer with a generalized Credential Issuer actor, enabling support for multiple trusted issuers through an issuer public key registry. 4. Added an account recovery mechanism based on credential re-issuance, with automatic revocation of the lost device’s cryptographic key. 5. Issuer-signed revocation requests are added as a third source of the revocation registry. 6. Expanded and reorganized the module structure to incorporate Service Provider functionality, including registration, API key generation and rotation, verification requirement configuration, and verification log monitoring. Issuer-signed revocation requests are added as a third source of the revocation registry. 7.  Updated the existing mobile application and browser extension modules to integrate with the newly introduced components and functionality. 8. Revised all documentation to ensure consistency with the expanded system scope and architecture. |
| Problem is very precise and limited. Scope is limited, needs improvement. |  |

# Approval

| Role | Name | Signature | Date |
| --- | --- | --- | --- |
| Supervisor | Ms. Seemab Khan |  |  |
| FYP Head | Dr. Farhad Muhammad Riaz |  |  |

**Table of Contents**

	Revision History	2

	Application Evaluation and Review History	2

	Approval	3

	Chapter 1: Introduction	1

		1.1 Purpose	1

		1.2 Scope	1

		1.3 Modules	3

		1.4 Definitions, Acronyms and Abbreviations	4

		1.5 Document Overview	6

	1.6 Chapter Summary	6

	Chapter 2: Overall Description and Requirements Elicitation	7

	2.1 Product Perspective	7

	2.2 User Classes and Characteristics	8

	2.3 Operating Environment	9

	2.4 Design and Implementation Constraints, Assumptions and Dependencies	10

	2.5 Requirement Identifying Techniques	13

	2.5.1 Elicitation	13

	2.5.2 Stakeholders	13

	2.5.3 Prioritization	13

	2.5.4 Validation	13

	2.6 Chapter Summary	14

	Chapter 3: Software Requirements Specification	15

	3.1 Functional Requirement Catalogue	15

	3.2 Functional Requirement Specification	17

	3.2.1  MOD-1: User Onboarding and Profile Setup	17

	3.2.2  MOD-2: Credential Wallet	22

	3.2.3  MOD-3: Notification System	26

	3.2.4  MOD-4: Approval and Rejection Interface	27

	3.2.5  MOD-5: Proof Generation System	29

	3.2.6. MOD-6: Verification History and Logs	31

	3.2.7. MOD-7: Browser Extension Interface	32

	3.2.8. MOD-8: Web Portal	34

	3.3 Use Case Specification	41

	3.4 Event Response Table	57

	3.5 Business Rules	60

	3.6 Non-Functional Requirements	63

	3.7 External Interface Requirements	67

	3.7.1. User Interface Requirements	67

	3.7.2. Software Interfaces	68

	3.7.3. Hardware Interfaces	68

	3.7.4. Communications Interfaces	69

	3.8 Chapter Summary	70

	Chapter 4: System Design	71

	4.1 Design Methodology and Software Process Model	71

	4.2 Architectural Design	73

	4.2.1 Architecture Style	74

	4.2.2 Decomposition	76

	4.2.3 Deployment View	79

	4.2.4 Architecture Decision Records	80

	4.3 Design Models	82

	4.3.1 Component Diagram	83

	4.3.2 Class Diagram	87

	4.3.3 Sequence Diagrams	90

	4.3.3.1. Issuance	90

	4.3.3.2. Verification Cycle	91

	4.3.3.3. Issuer Revocation	92

	4.3.3.4. Account Recovery	93

	4.3.4 Activity Diagram	94

	4.3.5 State Diagrams	95

	4.3.5.1. Credential Lifecycle	95

	4.3.5.2. Verification Session	96

	4.4 Data Design	97

	4.4.1 Data Storage Overview	97

	4.4.2 Data Dictionary	98

	4.4.3 ER Diagram	106

	4.4.4 Normalization	107

	4.4.5 Indexes	108

	4.4.6 Constraints and Integrity	109

	4.4.7 Retention	111

	4.5 Human Interface Design	111

	4.5.1 Design Basis	111

	4.5.2 Screen Inventory	112

	4.5.3 Key Screens	115

	4.5.4 Interaction Rules	120

	4.5.5 Navigation Flow	121

	4.6 Security, Error Handling and Logging Design	124

	4.6.1 Authentication and Authorization	124

	4.6.2 Data Protection	124

	4.6.3 Security Controls	125

	4.6.4 Error Handling	127

	4.6.5 Logging and Audit Design	128

	4.7 Risk Analysis and Sprint Plan	129

	4.7.1 Risk Analysis	129

	4.7.2 Sprint Plan	131

	4.8 Chapter Summary	134

	Chapter 5: Implementation and Deployment	135

	5.1 Algorithms	135

	5.1.1 ALG-001 GenerateProof	136

	5.1.2 ALG-002 VerifyProof	137

	5.1.3 ALG-003 ConsumeNonce	139

	5.1.4 ALG-004 ComputeCredentialStatus	140

	5.1.5 ALG-005 ExpireSessions	141

	5.1.6 ALG-006 ValidateQrChallenge	142

	5.1.7 ALG-007 AuthenticateDeviceChallenge	142

	5.1.8 ALG-008 AcceptIssuerRevocation	144

	5.1.9 ALG-009 RotateApiKey	145

	5.2 External APIs/SDKs	146

	5.3 REST API Specification	148

	5.4 Implemented User Interface	161

	5.4.1 Mobile Application	162

	5.4.2 Chrome Extension	168

	5.4.3 Web Portal	168

	5.5 Deployment	173

	5.5.1 Environments	173

	5.5.2 Server Setup	173

	5.5.3 Reverse Proxy and TLS	175

	5.5.4 Configuration and Secrets	176

	5.5.5 CI/CD	177

	5.5.6 Backup and Monitoring	177

	5.5.7 Rollback	177

	5.5.8 Deployment Diagram	178

	5.6 Chapter Summary	178

	Chapter 6: Testing, Evaluation and Conclusion	179

	6.1 Unit Testing	179

	6.2 Functional Testing	188

	6.3 Business Rules Testing	200

	6.4 Integration Testing	206

	6.5 Non-Functional Testing	209

	6.6 Test Summary and Defect Log	212

		6.7 Requirements Traceability Matrix	213

		6.8 Conclusion, Limitations and Future Enhancements	217

	6.8.1 Conclusion	217

	6.8.2 Limitations	217

	6.8.3 Future Enhancements	219

	6.9 Chapter Summary	219

	References	220

	Appendices	221

	Appendix A: Use Case List	221

	Appendix B: Functional Requirements List	222

	Appendix C: Glossary	223

	Appendix D: TBD List	224

	Appendix E: Sample Test Data	224

# Chapter 1: Introduction

This chapter introduces NexusID. It states the purpose and readership of this document, the scope of the system, the modules that make up the system, the terms used throughout the document, and the organization of the remaining chapters.

## Purpose

This document specifies the requirements and design of NexusID, a privacy-preserving identity verification system that allows a user to prove a specific personal attribute to an online platform without disclosing the underlying personal data. The system consists of a React Native mobile application, a Chrome browser extension, a Next.js web portal, and a Node.js backend server. Together they enable selective disclosure-based verification using SD-JWT [1], RSA, and SHA-256 [2].

The document combines the Software Requirements Specification (SRS) and the Software Design Specification (SDS). It defines what the system shall do, describes how the system is designed and implemented, and records how it is tested against its requirements.

The document is intended for two groups. The student development team uses it to implement the system, keep the four components consistent with each other, and verify the completed system against the specified behavior. The Project Supervisor and the Final Year Project evaluation committee use it to assess whether the system meets its stated requirements.

##  Scope

Online platforms commonly ask users to submit a full identity record, such as a national ID card or an academic transcript, to confirm a single condition like legal age or a minimum CGPA. NexusID removes this need. The platform receives only a cryptographic confirmation that the condition is satisfied, and the user approves every request before anything is sent. The backend server routes communication between the components without accessing raw personal data.

***Table 1******.1******: Scope of NexusID***

| Scope Category | Description |
| --- | --- |
| In Scope | Four components: an Android mobile application (React Native) that serves as the credential wallet, a Chrome browser extension, a web portal (Next.js) with End User and Service Provider roles, and a backend server (Node.js, Express.js, PostgreSQL). |
|  | Three actors: End User, Service Provider, and Credential Issuer. |
|  | Credential issuance by the Credential Issuer, validated against the issuer public key registry, using a fixed catalog of predicate claims for national identity, degree, university enrollment, and employment attributes. Every credential carries a unique credential ID and an expiry. |
|  | Local credential storage and management in the mobile application, with credentials encrypted at rest and protected by in-app authentication. |
|  | User-approved generation of selective disclosure proofs using SD-JWT, RSA, and SHA-256, verification of each proof by the backend server, and nonce, timestamp, and session checks against replay. |
|  | A revocation registry fed by three sources: credential invalidation on attribute update, device key revocation on account recovery, and signed revocation requests from the Credential Issuer. |
|  | Account recovery through credential re-issuance. |
|  | Service Provider registration, API key generation and rotation, verification requirement configuration, and verification log monitoring. |
|  | End User verification history. |
| Out of Scope | An iOS application. |
|  | Browsers other than Google Chrome. |
|  | Integration with real government or institutional databases such as NADRA, since issuance is simulated by team-operated Credential Issuer services. |
|  | Identity proofing before issuance, and the decision or detection of when a credential should be revoked. Both remain the responsibility of the issuer. |
|  | Offline operation, since an internet connection is required. |
|  | Production-scale hosting. |
| Benefits | End Users keep control of their personal data, disclose only the result of a condition, and approve each request. |
|  | Service Providers obtain a verifiable confirmation without receiving or storing raw personal data, and integrate through an API key and a code snippet. |
|  | New issuers can be added through the issuer public key registry without changing the verification workflow. |
|  | Compared with social logins, password managers, and digital wallets, which still transmit full personal records to the platform, NexusID supports credential revocation and multi-issuer trust, which the related systems reviewed in the project proposal [3] do not address. |

##  Modules

***Table ******1.******2: Modules of NexusID***

| Module ID | Module Name | Description | Primary Actor |
| --- | --- | --- | --- |
| MOD-1 | User Onboarding and Profile Setup | Account registration, device pairing, and attribute submission to the Credential Issuer for credential signing. | End User |
| MOD-2 | Credential Wallet | Local storage and management of signed credentials, including invalidation and re-issuance on update, and display of revoked status. | End User |
| MOD-3 | Notification System | Real-time push notifications for incoming verification requests. | End User |
| MOD-4 | Approval and Rejection Interface | User review and decision on incoming verification requests. | End User |
| MOD-5 | Proof Generation System | Local generation of SD-JWT based selective disclosure proofs using RSA and SHA-256. | End User |
| MOD-6 | Verification History and Logs | Chronological record of past verification requests and their outcomes. | End User |
| MOD-7 | Browser Extension Interface | Detection of verification requests, device pairing, and relay of proofs between websites and the mobile application. | End User |
| MOD-8 | Web Portal | Role-based dashboards for End Users (device and history management, account recovery) and Service Providers (verification configuration, API key management, logs), plus the backend functions that create verification sessions, verify proofs, and return outcomes to Service Providers. | End User, Service Provider |

The Credential Issuer has no module of its own because it is an external actor. It interacts with the system through issuance (MOD-1), re-issuance (MOD-2), account recovery (MOD-8), and by sending signed revocation requests to the backend server.

##  Definitions, Acronyms and Abbreviations

***Table ******1.******3: Definitions, Acronyms and Abbreviations***

| Term or Acronym | Definition |
| --- | --- |
| Android Keystore | Hardware-backed secure storage on Android devices that holds the private part of the device key, which is never exported, and the key that protects locally stored credentials. |
| API | Application Programming Interface. |
| API Key | A secret token that authenticates a Service Provider’s backend system when it creates verification sessions and retrieves outcomes. |
| Attribute | A personal fact about an End User, such as nationality, employment status, or CGPA, submitted for credential issuance. |
| Backend Server | The Node.js server that routes communication between the mobile application, browser extension, and web portal, verifies proofs on behalf of Service Providers, and maintains the issuer public key registry and the revocation registry. It stores no claim values. |
| Credential | A digitally signed SD-JWT issued by a Credential Issuer that contains claims about an End User. |
| Credential ID | A unique identifier carried in every credential, used to reference the credential in the revocation registry and in issuer revocation requests. |
| Credential Issuer | A trusted authority that validates submitted attributes and signs credentials with its own RSA private key. In the real world this role is held by separate organizations, such as national identity, education, university, and employment authorities. In this prototype it is simulated by team-operated services. |
| Credential Wallet | The part of the mobile application in which credentials are stored and managed. |
| CI/CD | Continuous integration and continuous delivery. |
| Device Key | The RSA key pair generated for an End User’s device. The private key stays in Android Keystore and the public key is stored on the backend server. |
| End User | A person who holds credentials in the mobile application and uses them to prove attributes to Service Providers. |
| FCM | Firebase Cloud Messaging, the push notification service used to deliver verification requests to the mobile application. |
| HTTPS | Hypertext Transfer Protocol Secure, HTTP carried over TLS. |
| In-App Authentication | A fingerprint, face, or device PIN check performed by the mobile application before credentials are displayed or a verification request is approved. |
| Issuer Public Key Registry | A backend registry of the public keys of recognized Credential Issuers, used to confirm that a credential was signed by a recognized issuer. |
| JWT | JSON Web Token, a compact signed token format on which SD-JWT is built [4]. |
| JSON | JavaScript Object Notation, a text format for structured data. |
| Nonce | A single-use random value generated by the backend server for a verification session and embedded in the resulting proof to prevent replay. |
| Pairing | Linking the browser extension to an End User’s mobile application by scanning a QR code. |
| Predicate Claim | A claim in a credential, signed by the Credential Issuer, that states the result of a condition, such as age over 18, so that a proof can disclose the result without disclosing the underlying value. |
| Proof | A signed SD-JWT presentation generated on the End User’s device that discloses only the predicate claim requested by the Service Provider. |
| QR Code | Quick Response code, a two-dimensional barcode scanned with the mobile application camera. |
| Re-issuance | Issuing a new credential after an attribute update or account recovery. |
| Revocation Registry | A backend registry of revoked credentials and revoked device keys, checked when a proof is verified. |
| RSA | Rivest-Shamir-Adleman, the public key cryptosystem used for digital signatures in NexusID. |
| REST | Representational State Transfer, the style of the backend API. |
| SD-JWT | Selective Disclosure for JWTs, a format in which the holder of a signed credential reveals chosen claims while the others stay hidden [1]. |
| Selective Disclosure | Revealing only chosen claims of a credential instead of the whole credential. |
| Service Provider | An online platform that requests verification of an attribute condition and receives the outcome from NexusID. Also called the verifier. |
| SHA-256 | A cryptographic hash function that produces a 256-bit digest, used to detect any alteration of signed content [2]. |
| TLS | Transport Layer Security, the protocol that protects data in transit. |
| Verification Request | A request from a Service Provider for confirmation that an End User satisfies a specific attribute condition. |
| Verification Session | A single verification attempt, identified by a session ID and a nonce, both generated by the backend server when the Service Provider backend requests verification. |

##  Document Overview

The remainder of this document is organized as follows.

- **Chapter 2** gives the overall description: the product perspective, user classes, operating environment, design and implementation constraints, assumptions and dependencies, and the techniques used to identify and validate requirements.

- **Chapter 3** specifies the requirements: the functional requirement catalogue and specifications, use cases, business rules, non-functional requirements, and external interfaces.

- **Chapter 4** presents the system design: methodology, architecture, design models, data design, human interface design, security, error handling and logging design, and the risk analysis and sprint plan.

- **Chapter 5** documents the implementation and deployment: algorithms, external APIs and SDKs, the REST API specification, the implemented user interface, and deployment.

- **Chapter 6** covers testing, evaluation, and conclusion: unit, functional, business rules, integration, and non-functional tests, the test summary and defect log, the requirements traceability matrix, and the limitations and future enhancements.

- The **References** and **Appendices** (use case list, glossary, TBD list, and sample test data) close the document.

Every requirement, use case, business rule, and test carries a unique ID that stays the same across design, implementation, and testing. Mandatory requirements use “shall”. Priorities are High, Medium, or Low, as defined in Section 2.5.

## 1.6 Chapter Summary

This chapter introduced NexusID as a privacy-preserving identity verification system built from a mobile application, a browser extension, a web portal, and a backend server. It defined the scope, including what is deliberately left out, listed the eight modules, and set the vocabulary used in the rest of the document. Chapter 2 places the system in its operating context and describes its users, environment, constraints, and requirement-gathering techniques.

# Chapter 2: Overall Description and Requirements Elicitation

This chapter describes the context in which NexusID operates. It presents the product perspective, the user classes, the operating environment, the constraints, assumptions, and dependencies that shape the design, and the techniques used to identify, prioritize, and validate the requirements in Chapter 3.

## 2.1 Product Perspective

NexusID is a new product. It is not a new version of an existing system or part of an established product line. It is developed as a working prototype that demonstrates a privacy-preserving alternative to conventional identity verification methods such as social logins, password managers, and digital wallets, which transmit full personal records to the requesting platform.

NexusID is self-contained and modular. In this prototype the Credential Issuer is simulated by team-operated services, one for each attribute category, that stand in for the separate organizations that would issue credentials in practice, such as NADRA for national identity attributes. Real issuers can be registered in the issuer public key registry later without changing the verification workflow.

The system operates among three external actors and one external service. The End User holds credentials and responds to verification requests. The Service Provider requests verification and receives the outcome from NexusID. The Credential Issuer validates attributes, signs credentials, and sends signed revocation requests. Fig. 2.1 shows the system boundary and the interfaces between NexusID and these external elements.

***Fig. 2.1: Context Diagram of NexusID***

## 2.2 User Classes and Characteristics

***Table 2.1: User Classes and Characteristics***

| User Class or Actor | Description | Expected Skills | Main Responsibilities or Interactions |
| --- | --- | --- | --- |
| End User | An individual who holds credentials in the mobile application and proves attribute conditions to online platforms. Uses the mobile application, the Chrome extension, and the web portal under the User role. Access is limited to the End User’s own account, credentials, devices, and history. Use is occasional, whenever a platform requests verification, with infrequent credential management. | No cryptographic or technical background. Basic smartphone and browser use, including scanning a QR code and responding to a notification. | Registers an account, pairs the mobile application with the extension, submits attributes for credentials, manages the credential wallet, approves or declines verification requests, reviews verification history, manages paired devices, and recovers the account after device loss. |
| Service Provider | An online platform that must confirm an attribute condition before granting a service. Uses the web portal under the Service Provider role and its own backend system through the session and result interfaces. Access is limited to its own configuration, API keys, and logs. Configuration is occasional and log monitoring is regular. | Basic technical familiarity: can embed a code snippet in its website and keep an API key secret on its backend. | Registers an account, configures the conditions it requires, generates and rotates API keys, creates verification sessions with its API key, retrieves verification outcomes, and monitors verification logs. |
| Credential Issuer | An external trusted authority that validates attributes and signs credentials. In the real world this role is held by separate organizations for national identity, degree, university enrollment, and employment attributes. In this prototype it is simulated by team-operated services with no user interface. Access is limited to the issuance, re-issuance, and revocation interfaces. Interaction occurs at issuance, re-issuance, account recovery, and revocation. | Operates its own validation process and protects its own signing keys. | Validates submitted attributes, signs credentials with its RSA private key, returns signed credentials, sends signed revocation requests, and keeps its public key registered in the issuer public key registry. |

	## 2.3 Operating Environment	

***Table 2.2: Operating Environment of NexusID***

| Environment Item | Specification or Version | Purpose |
| --- | --- | --- |
| Mobile client | Android device with hardware-backed Android Keystore. Minimum Android version is 7.0 (API level 24). React Native 0.84. Encrypted SQLite database for stored credentials. | Credential wallet, proof generation, and approval of verification requests. |
| Browser extension | Google Chrome, current stable release. JavaScript (ES2024) with Chrome Extension API. | Pairing, detection of verification requests, and relay of results between websites and the mobile application. |
| Web portal | Next.js 14 with React 18. Current versions of Google Chrome, Mozilla Firefox, and Microsoft Edge on desktop and mobile. | End User and Service Provider dashboards. |
| Backend server | Node.js 20 or later with Express.js 5 and Prisma 6. | Routing of requests and notifications, proof verification, registries, and the programmatic interface for Service Providers. |
| Database | PostgreSQL 16. | Persistent storage of the backend data defined in Section 4.4. |
| Push service | Firebase Cloud Messaging. | Delivery of push notifications to the mobile application. |
| Deployment | Docker Compose with Nginx as the reverse proxy. | Hosting of the backend, portal, and issuer services. |
| Network | Internet connection using HTTPS with TLS 1.3 between clients and the server. | Communication between the components. |
| Location and hosting | Prototype for Air University, Islamabad. Hosting environment is specified in Section 5.5. | Development, testing, and demonstration. |

- OE-001: The mobile application shall operate on Android devices only. Support for iOS is a possible future extension.

- OE-002: The browser extension shall operate on Google Chrome only. Support for other browsers such as Firefox and Edge is a possible future extension.

- OE-003: The web portal shall operate correctly on current versions of Google Chrome, Mozilla Firefox, and Microsoft Edge, on desktop and mobile.

- OE-004: The backend server shall run on Node.js with Express.js and shall use PostgreSQL as its database.

- OE-005: The system shall require an active internet connection on the mobile device, the browser, and the backend server for verification requests, proof transmission, and push notification delivery.

- OE-006: The system shall have no dependency on a specific geographic location for End Users, Service Providers, or server hosting beyond standard internet connectivity.

## 2.4 Design and Implementation Constraints, Assumptions and Dependencies

The following constraints restrict design and implementation options. CON-001 to CON-004 follow the technology stack chosen for the project. The remaining constraints state their rationale individually.

- CON-001: The mobile application shall be developed using React Native.

- CON-002: The browser extension shall be developed using JavaScript with the Chrome      Extension API.

- CON-003: The web portal shall be developed using Next.js.

- CON-004: The backend server shall be developed using Node.js with Express.js.

- CON-005: The system shall use PostgreSQL as the server database, accessed through Prisma, and an encrypted SQLite database on the mobile device. 

- CON-006: Credentials and proofs shall be structured using the SD-JWT standard [1]. 

- CON-007: All digital signatures shall use RSA, and all integrity hashing shall use SHA-256 [2]. 

- CON-008: The End User’s private key shall be generated and stored exclusively within Android Keystore and shall never be exported, transmitted, or accessible outside it. 

- CON-009: Credentials stored on the mobile device shall be encrypted at rest, with the encryption key protected by Android Keystore.

- CON-010: Credential issuance shall be simulated by team-operated Credential Issuer services and shall not be integrated with real government or institutional databases. 

- CON-011: Push notifications shall be delivered through Firebase Cloud Messaging. 

- CON-012: Communication between the clients, the Service Provider backends, the Credential Issuer services, and the backend server shall use HTTPS with TLS 1.3, terminated at the reverse proxy.

Assumptions are conditions believed to be true but not guaranteed. Dependencies are external elements on which the project relies.

***Table 2.3: Assumptions and Dependencies***

| **ID** | **Type** | **Statement** | **Rationale or Source** | **Impact if Invalid** |
| --- | --- | --- | --- | --- |
| ASM-001 | Assumption | End Users have an active internet connection on the mobile device and the browser during verification. | OE-005 | Verification requests and proofs cannot be delivered. |
| ASM-002 | Assumption | The Credential Issuer validates submitted attributes correctly before signing. NexusID does not check whether an attribute is true. | Trust model of the system | Credentials could carry false claims that Service Providers would accept. |
| ASM-003 | Assumption | Service Providers keep their API keys secret. | Session requests are authenticated with the API key | Unauthorized parties could create verification sessions. |
| ASM-004 | Assumption | End Users keep a device lock (PIN, pattern, or biometric) enabled. | In-app authentication relies on the device lock | Stored credentials are exposed to anyone who holds the unlocked device. |
| ASM-005 | Assumption | Service Providers accept the outcome returned by NexusID as the result of verification. | The backend server verifies proofs on behalf of Service Providers | Service Providers would need to verify proofs themselves, which this design does not support. |
| DEP-001 | Dependency | Firebase Cloud Messaging is available to deliver push notifications. | CON-011 | End Users are not notified and requests expire unanswered. |
| DEP-002 | Dependency | Supported Android devices provide hardware-backed Android Keystore. | CON-008, CON-009 | The device key and the credential encryption key cannot be protected as specified. |
| DEP-003 | Dependency | The Chrome Extension API provides the permissions and messaging needed to detect requests and show notifications. | CON-002 | Verification requests cannot be detected in the browser. |
| DEP-004 | Dependency | The simulated Credential Issuer services are available for issuance, re-issuance, and account recovery. | CON-010 | Credentials cannot be issued, updated, or recovered. |
| DEP-005 | Dependency | Service Provider websites embed the provided integration snippet, and Service Provider backends call the session and result interfaces correctly. | Service Provider integration design | Verification requests are not initiated and outcomes are not retrieved. |

## 2.5 Requirement Identifying Techniques

### 2.5.1 Elicitation 

Two techniques were used to derive the functional requirements. 

Use case analysis was applied to the interactive parts of the system, the mobile application and the web portal, where the End User, the Service Provider, and the Credential Issuer perform goal-oriented interactions such as registering, approving a request, or configuring requirements. 

An event-response table was applied to the verification cycle, which is driven by system events such as request detection, notification delivery, proof checks, and revocation checks, rather than by direct user actions. 

Supporting techniques were a literature review of selective disclosure and revocation schemes, an analysis of existing identity tools, and low-fidelity mockups used as storyboards for interface-heavy flows.

### 2.5.2 Stakeholders

The stakeholders are the End Users who hold credentials, the Service Providers who request verification, the Credential Issuers who sign credentials, the Project Supervisor, Ms. Seemab Khan, and the Final Year Project evaluation committee.

### 2.5.3 Prioritization

Each functional requirement is assigned High, Medium, or Low priority. Each level has a stated criterion.

- High: the requirement is needed for the core verification flow or for a security guarantee. The system cannot demonstrate its purpose without it. Device pairing is an example.

- Medium: the requirement is needed for a complete and usable system, but a workaround exists if it is missing. Profile editing is an example.

- Low: the requirement adds convenience or transparency without affecting verification. Deleting history entries is an example.

### 2.5.4 Validation

Requirements are confirmed through reviews with the Project Supervisor, written acceptance criteria for every functional requirement, review of the mockups against the specified flows, and the requirements traceability matrix in Section 6.7, which links each requirement to design and test evidence. Each requirement is also checked to be uniquely identified, clear, feasible, and testable. The committee evaluation of the scope serves as the formal review of the overall requirements.

***Table 2.4: Requirement Identifying Techniques***

| Technique | Stakeholders or Source | Purpose | Evidence or Output |
| --- | --- | --- | --- |
| Literature review | Standards and research papers on selective disclosure, JWT, and revocation schemes [1], [4], [5], [6] | Establish the cryptographic and revocation approach | Reference list and the design choices in Chapter 4 |
| Analysis of existing systems | Social logins, password managers, digital wallets, and W3C Verifiable Credentials [7] | Identify the gaps that NexusID addresses | Related system analysis in the project proposal [3] |
| Use case analysis | End User, Service Provider, and Credential Issuer | Capture goal-oriented interactions | Use case diagram and detailed use cases in Chapter 3 |
| Event-response analysis | Verification cycle, revocation checks, and issuer revocation requests | Capture time-sensitive, system-driven behavior | Event-response table in Chapter 3 |
| Mockups and storyboarding | End User and Service Provider flows | Confirm screen flows and the information each screen needs | Mockups in the project proposal [3] and the screens in Section 4.5 |
| Supervisor and committee review | Ms. Seemab Khan and the FYP evaluation committee | Validate scope and requirements | Written feedback on the proposal versions and the committee comments in the Evaluation and Review History |

## 2.6 Chapter Summary

This chapter placed NexusID in context as a new, modular prototype operating among the End User, the Service Provider, and the Credential Issuer. It described the three user classes, the operating environment, the twelve constraints, the assumptions and dependencies, and the techniques used to elicit, prioritize, and validate requirements. Chapter 3 specifies the functional requirements, use cases, business rules, non-functional requirements, and external interfaces derived from this context.

# Chapter 3: Software Requirements Specification

This chapter specifies what NexusID shall do. It lists the functional requirements, specifies each one with its rationale and acceptance criteria, describes the use cases and the event-driven behavior of the verification cycle, and states the business rules, non-functional requirements, and external interfaces. Every requirement has a unique ID, is written to be testable, and carries that ID through design, implementation, and testing.

## 3.1 Functional Requirement Catalogue

***Table 3.1: Functional Requirement Catalogue***

| FR ID | Feature or Module | Requirement Title | Priority | Dependencies |
| --- | --- | --- | --- | --- |
| FR-001 | MOD-1 | Account Registration | High | None |
| FR-002 | MOD-1 | Device Key Generation and Storage | High | FR-001 |
| FR-003 | MOD-1 | Device Pairing via QR Code | High | FR-001, FR-002, FR-031 |
| FR-004 | MOD-1 | Issuer Public Key Registry | High | None |
| FR-005 | MOD-1 | Predicate Claim Catalog | High | FR-004 |
| FR-006 | MOD-1 | Attribute Submission for Credential Issuance | High | FR-001, FR-004, FR-005 |
| FR-007 | MOD-1 | Credential Issuance and Storage | High | FR-006 |
| FR-008 | MOD-1 | National Identity Information Upload | Medium | FR-001 |
| FR-009 | MOD-1 | Profile Editing | Medium | FR-001, FR-006 |
| FR-010 | MOD-2 | View Stored Credentials | High | FR-007, FR-015 |
| FR-011 | MOD-2 | Add, Update, and Delete Credentials | High | FR-007, FR-010 |
| FR-012 | MOD-2 | Credential Protection | High | FR-007 |
| FR-013 | MOD-2 | Credential Invalidation on Attribute Update | High | FR-009, FR-011 |
| FR-014 | MOD-2 | Re-Issuance After Invalidation | Medium | FR-013 |
| FR-015 | MOD-2 | In-App Authentication | High | FR-001 |
| FR-016 | MOD-2 | Credential Expiry | High | FR-007 |
| FR-017 | MOD-2 | Issuer Revocation Request Processing | Medium | FR-004 |
| FR-018 | MOD-2 | Revoked Credential Status and Notification | Medium | FR-010, FR-017 |
| FR-019 | MOD-3 | Real-Time Verification Notification | High | FR-003, FR-032 |
| FR-020 | MOD-3 | Verification Request Summary Display | High | FR-019 |
| FR-021 | MOD-4 | Approve or Decline Verification Request | High | FR-015, FR-020 |
| FR-022 | MOD-4 | Trigger Proof Generation on Approval | High | FR-021 |
| FR-023 | MOD-4 | Notify Platform on Rejection | Medium | FR-021 |
| FR-024 | MOD-4 | Verification Request Expiry | Medium | FR-019 |
| FR-025 | MOD-5 | Validate Requested Condition Against Stored Credential | High | FR-005, FR-007, FR-016, FR-022 |
| FR-026 | MOD-5 | Generate Selective Disclosure Proof | High | FR-025 |
| FR-027 | MOD-5 | Submit Proof to Backend | High | FR-026 |
| FR-028 | MOD-6 | View Verification History | Medium | FR-021 |
| FR-029 | MOD-6 | Display Verification Request Details | Medium | FR-028, FR-045 |
| FR-030 | MOD-6 | Delete Verification History Entries | Low | FR-028 |
| FR-031 | MOD-7 | Extension Pairing QR Code Generation | High | None |
| FR-032 | MOD-7 | Detect and Relay Verification Request | High | FR-031, FR-043 |
| FR-033 | MOD-7 | Display In-Browser Request Notification | Medium | FR-019, FR-032 |
| FR-034 | MOD-7 | Display Verification Result | Medium | FR-045 |
| FR-035 | MOD-8 | Role Selection at Login | High | None |
| FR-036 | MOD-8 | User Sign-In via QR Code | High | FR-002, FR-003, FR-035 |
| FR-037 | MOD-8 | Account Recovery via Re-Issuance | High | FR-001, FR-002, FR-007, FR-035 |
| FR-038 | MOD-8 | User Dashboard Display | Medium | FR-028, FR-036 |
| FR-039 | MOD-8 | Service Provider Registration | High | FR-035 |
| FR-040 | MOD-8 | API Key Generation and Rotation | High | FR-039 |
| FR-041 | MOD-8 | Configure Verification Requirements | High | FR-005, FR-039 |
| FR-042 | MOD-8 | Service Provider Dashboard Display | Medium | FR-039, FR-040, FR-045 |
| FR-043 | MOD-8 | Verification Session Creation | High | FR-040, FR-041 |
| FR-044 | MOD-8 | Backend Proof Verification | High | FR-004, FR-013, FR-017, FR-026, FR-027, FR-043 |
| FR-045 | MOD-8 | Verification Result Retrieval | High | FR-043, FR-044 |

## 3.2 Functional Requirement Specification

### 3.2.1  MOD-1: User Onboarding and Profile Setup

**FR-001: Account Registration**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-001 |
| Title | Account Registration |
| Requirement | The End User shall be able to register a NexusID account by providing a name, an email address, and a password. |
| Source | Project Proposal, Module 1, FE-1 |
| Rationale | A registered account is required before credentials or any other feature can be used. |
| Business Rule | BR-001 |
| Dependencies | None |
| Priority | High |
| Acceptance Criteria | (1) A valid name, unused email address, and password create the account and log the End User in. (2) An email address that is already registered is rejected with a message saying so. (3) Missing or invalid fields are rejected with an inline message for each field. (4) The password is stored only as a salted hash. |

**FR-002: Device Key Generation and Storage**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-002 |
| Title | Device Key Generation and Storage |
| Requirement | During account setup, the system shall generate an RSA key pair on the End User’s device, keep the private key exclusively in Android Keystore, and send the public key to the backend server. |
| Source | Project Proposal, Section 8.1 |
| Rationale | A private signing key must exist in hardware-backed storage before any proof can be signed. |
| Business Rule | BR-017 |
| Dependencies | FR-001 |
| Priority | High |
| Acceptance Criteria | (1) After registration the backend server holds a public key linked to the account. (2) No function of the application exports the private key. (3) Signing succeeds only through Android Keystore. (4) The public key is sent over HTTPS. |

**FR-003: Device Pairing via QR Code**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-003 |
| Title | Device Pairing via QR Code |
| Requirement | The End User shall be able to pair the mobile application with the Chrome extension by scanning the QR code displayed by the extension. |
| Source | Project Proposal, Module 1, FE-2; Module 7, FE-1 |
| Rationale | Pairing links one browser session to one mobile device so that requests reach the correct End User. |
| Business Rule | BR-002 |
| Dependencies | FR-001, FR-002, FR-031 |
| Priority | High |
| Acceptance Criteria | (1) Scanning a valid, unexpired code records the pairing and confirms success on both the extension and the application. (2) An expired or already used code is rejected and a new code can be requested. (3) After pairing, requests from that browser are routed only to the paired device. |

**FR-004: Issuer Public Key Registry**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-004 |
| Title | Issuer Public Key Registry |
| Requirement | The backend server shall maintain an issuer public key registry that lists each recognized Credential Issuer with its attribute category, public key, and service endpoint, and shall provide this information to the mobile application on request. |
| Source | Project Proposal, Section 3.3 |
| Rationale | The registry lets the system accept credentials from more than one issuer and tells the application where to send each attribute category. |
| Business Rule | BR-003, BR-010 |
| Dependencies | None |
| Priority | High |
| Acceptance Criteria | (1) The registry returns the endpoint and public key for each registered attribute category. (2) A credential signed by a key that is not in the registry is rejected (see FR-007). (3) An issuer entry added by the development team through configuration becomes usable without changes to application code. |

**FR-005: Predicate Claim Catalog**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-005 |
| Title | Predicate Claim Catalog |
| Requirement | The system shall define a fixed catalog of predicate claims, grouped by attribute category, that a Credential Issuer may sign, a Service Provider may request, and a proof may disclose. |
| Source | Team design decision (Section 2.5) |
| Rationale | SD-JWT discloses claims but does not compute conditions, so the result of each condition must be signed by the issuer at issuance. |
| Business Rule | BR-021 |
| Dependencies | FR-004 |
| Priority | High |
| Acceptance Criteria | (1) The catalog contains: national identity (age over 18, age over 21, nationality is Pakistani); education (holds a bachelor’s degree or higher); enrollment (currently enrolled; CGPA at least 2.0, at least 3.0, at least 3.5); employment (employment active). (2) A request for a predicate outside the catalog is rejected. (3) Issuance, requirement configuration, and proof generation use the same catalog entries. |

**FR-006: Attribute Submission for Credential Issuance**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-006 |
| Title | Attribute Submission for Credential Issuance |
| Requirement | The End User shall be able to select an attribute category, enter the required attribute values, and submit them to the registered Credential Issuer for that category. |
| Source | Project Proposal, Module 1, FE-3 |
| Rationale | Submitted attributes are the basis of the credentials used later to generate proofs. |
| Business Rule | BR-010, BR-021 |
| Dependencies | FR-001, FR-004, FR-005 |
| Priority | High |
| Acceptance Criteria | (1) The application looks up the issuer for the chosen category in the registry and sends the values directly to that issuer over HTTPS. (2) The backend server does not receive the attribute values. (3) Missing or invalid values are rejected with an inline message before submission. (4) An issuer rejection is shown to the End User with the reason, when one is provided. |

**FR-007: Credential Issuance and Storage**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-007 |
| Title | Credential Issuance and Storage |
| Requirement | When the Credential Issuer returns a signed credential in SD-JWT format, the system shall verify its signature against the issuer public key registry and store it in the credential wallet and register the credential’s metadata (credential ID, issuer, attribute category, expiry, and owning device) with the backend server, which holds no attribute values. The credential shall carry a unique credential ID, an expiry, and the predicate claims issued. |
| Source | Project Proposal, Module 1, FE-3 |
| Rationale | The application must confirm that a credential came from a recognized issuer before relying on it. |
| Business Rule | BR-003, BR-018 |
| Dependencies | FR-006, FR-012 |
| Priority | High |
| Acceptance Criteria | (1) A credential signed by a registered issuer is stored and its issuance is confirmed to the End User. (2) A credential with an invalid signature or from an unregistered issuer is discarded and the End User is told that issuance failed. (3) The stored credential contains a credential ID, an expiry, and the issued predicate claims. (4) The backend server holds the credential ID, issuer, category, expiry, and owning device of the credential and no attribute value. |

**FR-008: National Identity Information Upload**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-008 |
| Title | National Identity Information Upload |
| Requirement | The End User shall be able to upload national identity information in the mobile application, and the system shall store it encrypted on the device. |
| Source | Project Proposal, Module 1, FE-4 |
| Rationale | National identity information is the basis of credentials such as age and nationality. |
| Business Rule | BR-011 |
| Dependencies | FR-001 |
| Priority | Medium |
| Acceptance Criteria | (1) Uploaded information is stored only in encrypted form on the device. (2) It is never sent to the backend server. (3) It is sent only to the Credential Issuer, during attribute submission (FR-006). (4) Viewing it requires in-app authentication (FR-015). |

**FR-009: Profile Editing**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-009 |
| Title | Profile Editing |
| Requirement | The End User shall be able to edit previously submitted profile information, including personal attributes, at any time. |
| Source | Project Proposal, Module 1, FE-5 |
| Rationale | Users must be able to keep their information current as their circumstances change. |
| Business Rule | BR-006 |
| Dependencies | FR-001, FR-006 |
| Priority | Medium |
| Acceptance Criteria | (1) A change to a field that no credential depends on is saved immediately. (2) A change to an attribute that underlies a credential starts the invalidation process in FR-013. (3) Invalid values are rejected with an inline message. |

### 3.2.2  MOD-2: Credential Wallet

**FR-010: View Stored Credentials**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-010 |
| Title | View Stored Credentials |
| Requirement | The End User shall be able to view all credentials in the credential wallet, each showing its attribute category, issuer, status (Valid, Expired, or Revoked), and expiry date. |
| Source | Project Proposal, Module 2, FE-1 |
| Rationale | Users need visibility into what is stored on their device to keep control of their own data. |
| Business Rule | BR-020 |
| Dependencies | FR-007, FR-015 |
| Priority | High |
| Acceptance Criteria | (1) All stored credentials are listed. (2) Status is shown with both a color and a text label. (3) The list is displayed only after successful in-app authentication. |

**FR-011: Add, Update, and Delete Credentials**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-011 |
| Title | Add, Update, and Delete Credentials |
| Requirement | The End User shall be able to add, update, and delete individual credentials in the credential wallet. |
| Source | Project Proposal, Module 2, FE-2 |
| Rationale | Users must be able to manage their credentials as their attributes and needs change. |
| Business Rule | BR-012 |
| Dependencies | FR-007, FR-010 |
| Priority | High |
| Acceptance Criteria | (1) Adding a credential follows FR-006 and FR-007. (2) Updating a credential follows FR-013 and FR-014. (3) Deleting a credential requires confirmation and removes it from the device. (4) Deleting a credential does not remove its entry from the revocation registry. |

**FR-012: Credential Protection**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-012 |
| Title | Credential Protection |
| Requirement | The system shall store each credential on the device encrypted at rest, with the encryption key protected by Android Keystore, and shall verify the issuer’s signature on a stored credential before use so that any modification is detected. |
| Source | Project Proposal, Module 2, FE-3 |
| Rationale | Stored credentials contain personal data and must be protected from being read and from being altered. |
| Business Rule | None |
| Dependencies | FR-007 |
| Priority | High |
| Acceptance Criteria | (1) Stored credential data is not readable in plain form outside the application. (2) The encryption key cannot be exported from Android Keystore. (3) A credential whose content has been altered fails signature verification and is not used. |

**FR-013: Credential Invalidation on Attribute Update**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-013 |
| Title | Credential Invalidation on Attribute Update |
| Requirement | When an attribute underlying a credential is updated, the system shall invalidate the corresponding credential and add its credential ID to the revocation registry. |
| Source | Project Proposal, Module 2, FE-4 |
| Rationale | A credential signed for an outdated attribute value must no longer be usable, so that verification results stay accurate. |
| Business Rule | BR-006 |
| Dependencies | FR-009, FR-011 |
| Priority | High |
| Acceptance Criteria | (1) After the update the old credential is shown as Revoked. (2) Its credential ID appears in the revocation registry. (3) A verification request that would use it is refused. |

**FR-014: Re-Issuance After Invalidation**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-014 |
| Title | Re-Issuance After Invalidation |
| Requirement | After invalidating a credential, the system shall send a new issuance request for the updated attribute to the Credential Issuer that signed the original credential. |
| Source | Project Proposal, Module 2, FE-4 |
| Rationale | The End User must be able to obtain a current credential after an attribute change without repeating onboarding. |
| Business Rule | BR-013 |
| Dependencies | FR-013 |
| Priority | Medium |
| Acceptance Criteria | (1) The request goes to the issuer registered for the same attribute category. (2) On success the new credential is stored as in FR-007. (3) On rejection the End User is informed and may retry or cancel, and the old credential stays invalidated. |

**FR-015: In-App Authentication**

| **Attribute** | **Required Information** |
| --- | --- |
| Identifier | FR-015 |
| Title | In-App Authentication |
| Requirement | The system shall require the End User to authenticate with a fingerprint, face, or device PIN before credentials are displayed and before a verification request is approved. |
| Source | Project Proposal, Section 8.2 (device theft mitigation) |
| Rationale | A stolen phone that is unlocked must not expose credentials or allow fraudulent approvals. |
| Business Rule | BR-020 |
| Dependencies | FR-001 |
| Priority | High |
| Acceptance Criteria | (1) Opening the credential wallet requires successful authentication. (2) Approving a verification request requires successful authentication. (3) A failed authentication denies access and does not approve the request. (4) Authentication uses the biometric or PIN facility of the device. |

**FR-016: Credential Expiry**

| **Attribute** | **Required Information** |
| --- | --- |
| Identifier | FR-016 |
| Title | Credential Expiry |
| Requirement | The system shall refuse to use a credential whose expiry has passed and shall show it as Expired in the credential wallet. |
| Source | Team design decision (Section 2.5) |
| Rationale | An expiry limits how long a claim stays usable if the underlying fact changes without the issuer’s revocation request reaching the system. |
| Business Rule | BR-018 |
| Dependencies | FR-007 |
| Priority | High |
| Acceptance Criteria | (1) An expired credential is shown as Expired. (2) Proof generation does not use an expired credential. (3) The expiry is part of the signed credential and cannot be changed without detection. |

**FR-017: Issuer Revocation Request Processing**

| **Attribute** | **Required Information** |
| --- | --- |
| Identifier | FR-017 |
| Title | Issuer Revocation Request Processing |
| Requirement | The backend server shall accept a revocation request signed by a Credential Issuer, verify the signature against the issuer public key registry, confirm that the issuer signed the named credential, and add the credential ID to the revocation registry. |
| Source | Team design decision (replaces limitation LI-7 of the Project Proposal) |
| Rationale | Only the issuer knows when the underlying fact has changed. The issuer decides, and the system provides the means to enforce that decision. |
| Business Rule | BR-019 |
| Dependencies | FR-004 |
| Priority | Medium |
| Acceptance Criteria | (1) A request with a valid signature from the issuer of that credential adds the credential ID to the registry. (2) A request with an invalid signature, from an unregistered issuer, or from an issuer that did not sign the credential is rejected and logged. (3) A revoked credential cannot be reinstated. (4) Any later proof from that credential is flagged as revoked. |

**FR-018: Revoked Credential Status and Notification**

| **Attribute** | **Required Information** |
| --- | --- |
| Identifier | FR-018 |
| Title | Revoked Credential Status and Notification |
| Requirement | When a credential is revoked by its issuer, the system shall notify the End User and show the credential as Revoked in the credential wallet. |
| Source | Team design decision (Section 2.5) |
| Rationale | The End User should know that a credential no longer works. |
| Business Rule | BR-006 |
| Dependencies | FR-010, FR-017 |
| Priority | Medium |
| Acceptance Criteria | (1) The End User receives a notification that names the affected credential. (2) The wallet shows the credential as Revoked with a color and a text label. (3) Proof generation refuses the credential. (4) If the notification is not delivered, the wallet shows the credential as Revoked the next time it is opened. |

### 3.2.3  MOD-3: Notification System

**FR-019: Real-Time Verification Notification**

| **Attribute** | **Required Information** |
| --- | --- |
| Identifier | FR-019 |
| Title | Real-Time Verification Notification |
| Requirement | When the backend server receives a verification request relayed by the browser extension, the system shall deliver a push notification to the End User’s paired mobile application. |
| Source | Project Proposal, Module 3, FE-1 |
| Rationale | The End User must learn promptly that a website requests verification so that they can respond before it expires. |
| Business Rule | None |
| Dependencies | FR-003, FR-032 |
| Priority | High |
| Acceptance Criteria | (1) The notification reaches the paired device only. (2) It is delivered within the target in NFR-007. (3) Opening it shows the request screen. |

**FR-020: Verification Request Summary Display**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-020 |
| Title | Verification Request Summary Display |
| Requirement | The system shall show the name of the requesting platform and the requested condition, in plain language, when the End User opens a verification request. |
| Source | Project Proposal, Module 3, FE-2 |
| Rationale | The End User must see what is being requested to make an informed decision. |
| Business Rule | None |
| Dependencies | FR-019 |
| Priority | High |
| Acceptance Criteria | (1) The screen shows the platform name and the requested condition. (2) No cryptographic terms are shown. (3) Approve and Decline controls are shown on the same screen. (4) The platform name is the name registered by the Service Provider. It is not taken from the web page. |

### 3.2.4  MOD-4: Approval and Rejection Interface

**FR-021: Approve or Decline Verification Request**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-021 |
| Title | Approve or Decline Verification Request |
| Requirement | The End User shall be able to approve or decline a verification request before any information is sent to the requesting platform. |
| Source | Project Proposal, Module 4, FE-1 |
| Rationale | Users must keep explicit control over whether their information is shared in response to a request. |
| Business Rule | BR-004, BR-020 |
| Dependencies | FR-015, FR-020 |
| Priority | High |
| Acceptance Criteria | (1) No proof is generated or sent before the End User approves and authenticates. (2) Declining sends only the decline status. (3) The choice is final for that request. |

**FR-022: Trigger Proof Generation on Approval**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-022 |
| Title | Trigger Proof Generation on Approval |
| Requirement | Upon approval of a verification request, the system shall start the proof generation process. |
| Source | Project Proposal, Module 4, FE-2 |
| Rationale | Approval must lead directly to proof generation so that the requesting platform receives a timely response. |
| Business Rule | None |
| Dependencies | FR-021 |
| Priority | High |
| Acceptance Criteria | (1) Approval starts proof generation without further input. (2) Proof generation never starts without approval. |

**FR-023: Notify Platform on Rejection**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-023 |
| Title | Notify Platform on Rejection |
| Requirement | Upon decline of a verification request, the system shall dismiss the request and notify the requesting platform, through the backend server, that verification was declined. |
| Source | Project Proposal, Module 4, FE-3 |
| Rationale | The platform must receive a definite response when the user declines, so it does not wait indefinitely. |
| Business Rule | None |
| Dependencies | FR-021 |
| Priority | Medium |
| Acceptance Criteria | 1) The Declined outcome is recorded for the session and the Service Provider backend can retrieve it. (2) The request is no longer shown to the End User. (3) The outcome is recorded in the verification history. |

**FR-024: Verification Request Expiry**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-024 |
| Title | Verification Request Expiry |
| Requirement | If the End User does not respond within the response window, the system shall expire the request and notify the requesting platform that it expired without a response. |
| Source | Event-response analysis (Section 3.4) |
| Rationale | The requesting platform must not wait indefinitely for a response that may never come. |
| Business Rule | BR-022 |
| Dependencies | FR-019 |
| Priority | Medium |
| Acceptance Criteria | (1) After the response window (default 120 seconds, measured from session creation) the request can no longer be approved. (2) The Expired outcome is recorded for the session and the Service Provider backend can retrieve it. (3) The outcome is recorded in the verification history as Expired. |

### 3.2.5  MOD-5: Proof Generation System

**FR-025: Validate Requested Condition Against Stored Credential**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-025 |
| Title | Validate Requested Condition Against Stored Credential |
| Requirement | When proof generation is triggered, the system shall find, on the device, a stored credential that carries the requested predicate claim and that is signed by a registered issuer, not expired, and not marked Revoked. |
| Source | Project Proposal, Module 5, FE-1 |
| Rationale | A proof can only be generated if the requested condition is backed by a valid credential already held on the device. |
| Business Rule | BR-006, BR-018, BR-021 |
| Dependencies | FR-005, FR-007, FR-016, FR-022 |
| Priority | High |
| Acceptance Criteria | (1) A matching valid credential is selected. (2) If none exists, proof generation stops, the End User is told that the condition cannot be confirmed, and a failed outcome is recorded for the session. (3) The check makes no network call. |

**FR-026: Generate Selective Disclosure Proof**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-026 |
| Title | Generate Selective Disclosure Proof |
| Requirement | The system shall generate, on the device, an SD-JWT proof that discloses only the requested predicate claim and includes the credential ID, the session ID, the nonce issued by the Service Provider, and a timestamp. The proof shall be signed with the device private key held in Android Keystore and shall use SHA-256 digests. |
| Source | Project Proposal, Module 5, FE-2; Section 3.2 |
| Rationale | The proof must confirm eligibility without exposing personal data, which is the core privacy guarantee of the system. |
| Business Rule | BR-005, BR-014 |
| Dependencies | FR-025 |
| Priority | High |
| Acceptance Criteria | (1) The proof contains no claim other than the requested predicate claim and no raw attribute value. (2) It contains the credential ID, session ID, nonce, and timestamp. (3) Its signature verifies with the device public key. (4) Any change to the proof invalidates its signature or its digests. (5) No data is sent to the backend server during generation. |

**FR-027: ****Submit ****Proof ****to**** Backend**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-027 |
| Title | Submit Proof to Backend |
| Requirement | The system shall send the generated proof from the mobile application to the backend server over HTTPS. |
| Source | Project Proposal, Module 5, FE-3 |
| Rationale | The backend server verifies the proof on behalf of the Service Provider, so the proof must reach it. |
| Business Rule | BR-015 |
| Dependencies | FR-026 |
| Priority | High |
| Acceptance Criteria | (1) The proof is sent only after it has been generated and approved. (2) The request carries the proof and the session ID and no attribute values. (3) Transmission uses HTTPS. (4) If the backend server is unreachable, the End User is told and can retry within the response window. |

### 3.2.6. MOD-6: Verification History and Logs

**FR-028: View Verification History**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-028 |
| Title | View Verification History |
| Requirement | The End User shall be able to view a chronological log of past verification requests in the mobile application and in the web portal. The backend server holds the history as metadata only: platform name, requested condition, outcome, and time. |
| Source | Project Proposal, Module 6, FE-1 |
| Rationale | Users must be able to review past verification activity for transparency and accountability, on either client. |
| Business Rule | BR-023 |
| Dependencies | FR-021 |
| Priority | Medium |
| Acceptance Criteria | (1) The mobile application and the web portal show the same entries. (2) Entries are listed newest first. (3) No claim value is stored in or shown from the history. |

**FR-029: Display Verification Request Details**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-029 |
| Title | Display Verification Request Details |
| Requirement | The system shall display, for each history entry, the platform name, the requested condition, the date and time, and the outcome: approved, declined, or expired, and for approved requests whether verification succeeded or failed. |
| Source | Project Proposal, Module 6, FE-2 |
| Rationale | Users need enough detail per entry to understand what was shared and with whom. |
| Business Rule | None |
| Dependencies | FR-028, FR-045 |
| Priority | Medium |
| Acceptance Criteria | (1) Each entry shows the platform name, the requested condition, the date and time, and the outcome. (2) The outcome shown matches the outcome recorded for the session. |

**FR-030: Delete Verification History Entries**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-030 |
| Title | Delete Verification History Entries |
| Requirement | The End User shall be able to delete individual history entries or clear the entire verification history. |
| Source | Project Proposal, Module 6, FE-3 |
| Rationale | Users must keep control over their own activity data, including the ability to remove it. |
| Business Rule | BR-023 |
| Dependencies | FR-028 |
| Priority | Low |
| Acceptance Criteria | (1) Deleted entries disappear from both the mobile application and the web portal. (2) Deleting does not remove the Service Provider’s log entry or the audit log. (3) Clearing the whole history requires confirmation. |

### 3.2.7. MOD-7: Browser Extension Interface

**FR-031: Extension Pairing QR Code Generation**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-031 |
| Title | Extension Pairing QR Code Generation |
| Requirement | The browser extension shall generate a unique QR code that the End User’s mobile application can scan to pair with the extension. |
| Source | Project Proposal, Module 7, FE-1 |
| Rationale | A unique code securely links one browser session to one mobile device. |
| Business Rule | BR-002, BR-022 |
| Dependencies | None |
| Priority | High |
| Acceptance Criteria | (1) Each generated code is unique and can be used once. (2) A code expires after the QR validity window (default 120 seconds). (3) A new code can be requested at any time. |

**FR-032: Detect and Relay Verification Request**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-032 |
| Title | Detect and Relay Verification Request |
| Requirement | The browser extension shall detect a NexusID verification request on a website, extract the session ID, the nonce, the requesting platform, and the requested condition, and relay them to the backend server. |
| Source | Project Proposal, Module 7, FE-2 |
| Rationale | Detection of the request starts the whole verification flow. |
| Business Rule | BR-005 |
| Dependencies | FR-031, FR-043 |
| Priority | High |
| Acceptance Criteria | (1) A request on a page with the integration snippet is detected without action from the End User. (2) The backend validates the session ID and nonce against the stored session and its expiry. (3) An unknown, expired, or invalid session is rejected and nothing is sent to the End User. (4) Pages without a request are ignored. |

**FR-033: Display In-Browser Request Notification**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-033 |
| Title | Display In-Browser Request Notification |
| Requirement | After relaying a verification request, the extension shall display a notification in the browser stating that the request has been sent to the End User’s mobile application. |
| Source | Project Proposal, Module 7, FE-3 |
| Rationale | The person browsing must know a request is pending, since the response happens on another device. |
| Business Rule | None |
| Dependencies | FR-019, FR-032 |
| Priority | Medium |
| Acceptance Criteria | (1) A browser notification appears after the request is relayed. (2) It states that the request is waiting on the mobile application. |

**FR-034: Display Verification Result**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-034 |
| Title | Display Verification Result |
| Requirement | The extension shall display the verification result (verified, failed, declined, or expired) in the browser once the verification process is complete. |
| Source | Project Proposal, Module 7, FE-5 |
| Rationale | The person browsing must see the outcome without checking the mobile application. |
| Business Rule | None |
| Dependencies | FR-045 |
| Priority | Medium |
| Acceptance Criteria | (1) The result appears after the backend receives the outcome for the session. (2) The result displayed matches the outcome recorded for the session. |

### 3.2.8. MOD-8: Web Portal

**FR-035: Role Selection at Login**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-035 |
| Title | Role Selection at Login |
| Requirement | The web portal shall present a role selection screen at login that lets the visitor continue as an End User or as a Service Provider. |
| Source | Project Proposal, Module 8, FE-1 |
| Rationale | The portal serves two user classes with different capabilities and must send each visitor to the correct dashboard. |
| Business Rule | None |
| Dependencies | None |
| Priority | High |
| Acceptance Criteria | (1) Both roles are offered. (2) Each role leads to its own sign-in method and dashboard. |

**FR-036: User Sign-In via QR Code**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-036 |
| Title | User Sign-In via QR Code |
| Requirement | The End User shall be able to sign in to the web portal by scanning a QR code with the mobile application, which authenticates by signing the portal’s challenge with the device key. |
| Source | Project Proposal, Module 8, FE-2 |
| Rationale | Authenticating with the existing device key avoids a separate password and ties portal access to the same trusted key used for verification. |
| Business Rule | BR-016, BR-002 |
| Dependencies | FR-002, FR-003, FR-035 |
| Priority | High |
| Acceptance Criteria | (1) A valid signature from a paired device opens the User dashboard. (2) An invalid signature or an unpaired device is refused. (3) The sign-in code expires and can be used once. (4) No password is requested. |

**FR-037: Account Recovery via Re-Issuance**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-037 |
| Title | Account Recovery via Re-Issuance |
| Requirement | The End User shall be able to recover the account after losing the mobile device by signing in to the web portal with the registration email and password, re-verifying with the Credential Issuer, and receiving newly issued credentials bound to a new device key. The system shall add the previous device key to the revocation registry. |
| Source | Project Proposal, Module 8, FE-3; Section 8.2 |
| Rationale | Recovery must be possible without locking the End User out for good, and a lost device must not keep producing valid proofs. |
| Business Rule | BR-007, BR-024 |
| Dependencies | FR-001, FR-002, FR-007, FR-035 |
| Priority | High |
| Acceptance Criteria | (1) Recovery requires the correct email and password and successful issuer re-verification. (2) Failed issuer re-verification denies recovery. (3) After recovery the previous device key is in the revocation registry and proofs signed with it are flagged as revoked. (4) A single-use QR code scanned on the new device links it to the account, and a new key pair is generated on it (5) The End User is told that recovery is complete. |

**FR-038: User Dashboard Display**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-038 |
| Title | User Dashboard Display |
| Requirement | The web portal shall display a user dashboard showing connected platforms, paired browsers and devices with the option to view or revoke each pairing, and the End User’s verification history. |
| Source | Project Proposal, Module 8, FE-4 |
| Rationale | Users need one place to see their connections and keep control of their account. |
| Business Rule | None |
| Dependencies | FR-028, FR-036 |
| Priority | Medium |
| Acceptance Criteria | (1) The dashboard lists connected platforms, pairings, and history. (2) Revoking a pairing ends it, and requests from that browser are no longer routed to the device. |

**FR-039: Service Provider Registration**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-039 |
| Title | Service Provider Registration |
| Requirement | The Service Provider shall be able to register and log in to the web portal with a platform name, an email address, and a password |
| Source | Project Proposal, Module 8, FE-5 |
| Rationale | Service Providers need an account to configure and manage their own verification integration. |
| Business Rule | BR-008 |
| Dependencies | FR-035 |
| Priority | High |
| Acceptance Criteria | (1) A valid platform name, email address, and password create the account and log the Service Provider in. (2) A registered email address is rejected with a message saying so. (3) Missing or invalid fields are rejected with an inline message. (4) The password is stored only as a salted hash. |

**FR-040: API Key Generation and Rotation**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-040 |
| Title | API Key Generation and Rotation |
| Requirement | The Service Provider shall be able to generate and rotate API keys for integrating NexusID verification into its own backend systems. |
| Source | Project Proposal, Module 8, FE-6 |
| Rationale | Service Providers need a secure, replaceable credential to authenticate their backend when sending verification requests. |
| Business Rule | BR-009 |
| Dependencies | FR-039 |
| Priority | High |
| Acceptance Criteria | (1) A generated key is shown once and stored only as a hash. (2) Rotating a key invalidates the previous key immediately. (3) A request with an invalid or rotated key is rejected. |

**FR-041: Configure Verification Requirements**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-041 |
| Title | Configure Verification Requirements |
| Requirement | The Service Provider shall be able to configure which predicate claims from the catalog it requires for its platform’s verification requests. |
| Source | Project Proposal, Module 8, FE-7 |
| Rationale | Different platforms need different conditions, and this configuration determines what is requested from End Users. |
| Business Rule | BR-021 |
| Dependencies | FR-005, FR-039 |
| Priority | High |
| Acceptance Criteria | (1) Only predicate claims from the catalog can be selected. (2) The saved configuration applies to later verification sessions. |

**FR-042: Service Provider Dashboard Display**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-042 |
| Title | Service Provider Dashboard Display |
| Requirement | The web portal shall display a service provider dashboard showing the verification log and an integration snippet for embedding NexusID verification on the Service Provider’s website. |
| Source | Project Proposal, Module 8, FE-8 |
| Rationale | Service Providers need visibility into their verification activity and a simple way to integrate. |
| Business Rule | None |
| Dependencies | FR-039, FR-040, FR-045 |
| Priority | Medium |
| Acceptance Criteria | (1) The log lists time, session ID, requested condition, and outcome for each verification. (2) The log does not identify the End User. (3) The integration snippet is displayed and can be copied. |

**FR-043: Verification Session Creation**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-043 |
| Title | Verification Session Creation |
| Requirement | The backend server shall accept a verification session request from a Service Provider’s backend, authenticated with its API key, containing the requested predicate claim. It shall validate the key and the predicate against the Service Provider’s configured requirements, generate a session ID and a single-use nonce, store the session, and return both to the Service Provider. |
| Source | Project Proposal, Section 3.3 (authorization of service providers) |
| Rationale | Only registered Service Providers should be able to create requests, and generating the nonce in the backend means replay protection does not depend on how each Service Provider implements it. |
| Business Rule | BR-005, BR-021 |
| Dependencies | FR-040, FR-041 |
| Priority | High |
| Acceptance Criteria | (1) A valid key and a configured predicate create a session and return the session ID and nonce. (2) An invalid key is rejected. (3) A predicate that is not configured for that Service Provider is rejected. (4) Every nonce is unique across all sessions. (5) A session expires after the response window (default 120 seconds). |

**FR-044: ****Backend Proof ****Verification**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-044 |
| Title | Backend Proof Verification |
| Requirement | The backend server shall verify a received proof by checking the device signature, the issuer signature against the issuer public key registry, the nonce and session ID, the timestamp, the credential expiry, and the revocation registry for the credential ID and the device key. It shall accept the proof only if every check passes. |
| Source | Project Proposal, Section 3.3 (trust flow); Section 8.2 (replay prevention) |
| Rationale | Verification is performed once, by NexusID, which owns the registries. Service Providers rely on its outcome. |
| Business Rule | BR-003, BR-005, BR-006, BR-007, BR-015, BR-018, BR-022 |
| Dependencies | FR-004, FR-013, FR-017, FR-026, FR-027, FR-043 |
| Priority | High |
| Acceptance Criteria | (1) A proof with an invalid device or issuer signature is rejected. (2) A proof whose nonce was already used, or whose session ID does not match, is rejected. (3) A proof older than the proof validity window (default 60 seconds) is rejected. (4) A proof from an expired credential, or whose credential ID or device key is in the revocation registry, is rejected. (5) A proof that passes every check is accepted. (6) Every result is recorded as an outcome (FR-045). (7) The backend server stores no claim values. |

**FR-045: Verification ****Result Retrieval**

| Attribute | Required Information |
| --- | --- |
| Identifier | FR-045 |
| Title | Verification Result Retrieval |
| Requirement | The backend server shall record one outcome per session (verified, failed with a reason, declined, or expired), store it in the Service Provider log and the End User’s history, return it to the Service Provider’s backend on a request authenticated with its API key, and relay it to the browser extension. |
| Source | Project Proposal, Module 7, FE-5; Section 3.3 (audit logs) |
| Rationale | History, logs, the Service Provider’s decision, and the on-screen result all depend on a single recorded outcome per session. |
| Business Rule | BR-015 |
| Dependencies | FR-043, FR-044 |
| Priority | High |
| Acceptance Criteria | (1) One outcome is stored per session. (2) It appears in the Service Provider log and in the End User’s history. (3) The Service Provider backend retrieves it with its API key. (4) A request with an invalid key, or for a session that belongs to another Service Provider, is rejected. (5) The outcome is made available to the extension, which retrieves it from the backend server by polling (6) The outcome contains no claim values. |

## 3.3 Use Case Specification

Use cases describe how the actors interact with the system. Fig. 3.1 shows the actors and use cases. Each use case is then specified in the tables that follow.

*Fig. 3.1: Use Case Diagram of NexusID*

**UC-001: Register Account**

| Field | Description |
| --- | --- |
| Use Case ID | UC-001 |
| Use Case Name | Register Account |
| Actors | Primary Actor: End User |
| Description | An End User creates a NexusID account in the mobile application. A device key pair is generated during setup. |
| Trigger | The End User selects Create Account in the mobile application. |
| Preconditions | 1. The mobile application is installed.  2. No account exists for the End User’s email address. |
| Postconditions | 1. The account is stored.  2. The private key is held in Android Keystore and the public key is stored on the backend server. 3. The End User is logged in. |
| Normal Flow | 1. End User selects Create Account. 2. System displays a form for name, email address, and password. 3. End User enters the details and submits. (see 3.E1, 3.E2)  4. System validates the details and creates the account. 5. System generates an RSA key pair in Android Keystore and sends the public key to the backend server. (see 5.E1)  6. System logs the End User in and sends a confirmation email. |
| Alternative Flows | None |
| Exceptions | 3.E1 Email address already registered:  1. System informs the End User.  2. End User enters a different address (return to step 3) or cancels (use case ends). 3.E2 Invalid or incomplete input:  1. System shows which fields are missing or invalid.  2. End User corrects them and resubmits (return to step 3). 5.E1 Key generation or public key upload fails:  1. System informs the End User that setup was not completed.  2. End User retries (return to step 5). |
| Business Rules | BR-001, BR-017 |
| Assumptions | ASM-001 |
| Related Requirements | FR-001, FR-002 |

**UC-002: Pair Mobile App with Browser Extension**

| Field | Description |
| --- | --- |
| Use Case ID | UC-002 |
| Use Case Name | Pair Mobile App with Browser Extension |
| Actors | Primary Actor: End User |
| Description | An End User links the mobile application to the Chrome extension by scanning a QR code, so that verification requests from that browser reach the correct device. |
| Trigger | The End User selects the option to pair a device in the extension or in the mobile application. |
| Preconditions | 1. The End User has a registered account and is logged in on the mobile application (see UC-001).  2. The Chrome extension is installed. |
| Postconditions | 1. The mobile application and the browser extension are recorded as paired.  2. Requests detected by the extension are routed to the paired device. |
| Normal Flow | 1. End User opens the extension, which generates and displays a unique QR code. (see 1.E1) 2. End User opens the mobile application and selects Scan QR Code. 3. End User scans the code. (see 3.E1)  4. System verifies the code and links the device with the browser session.  5. System confirms the pairing on the extension and on the mobile application. |
| Alternative Flows | None |
| Exceptions | 1.E1 QR code expires before it is scanned:  1. System invalidates the code.  2. End User requests a new code (return to step 1).  3.E1 Code is invalid or already used:  1. System informs the End User.  2. End User requests a new code (return to step 1). |
| Business Rules | BR-002, BR-022 |
| Assumptions | ASM-001 |
| Related Requirements | FR-003, FR-031 |

**UC-003: Submit Attribute for Credential Issuance**

| Field | Description |
| --- | --- |
| Use Case ID | UC-003 |
| Use Case Name | Submit Attribute for Credential Issuance |
| Actors | Primary Actor: End User Secondary Actor: Credential Issuer |
| Description | An End User submits an attribute directly to the Credential Issuer registered for its category and receives a signed credential that is stored in the credential wallet. |
| Trigger | The End User selects the option to add a credential. |
| Preconditions | 1. The End User has a registered account (see UC-001).  2. A Credential Issuer is registered for the selected attribute category. |
| Postconditions | 1. A signed credential with a credential ID and an expiry is stored encrypted in the wallet.  2. The backend server holds the credential’s metadata but no attribute values. |
| Normal Flow | 1. End User selects an attribute category.  2. System retrieves the issuer endpoint and public key for that category from the issuer public key registry.  3. End User enters the attribute values. (see 3.A1)  4. End User submits them. (see 4.E1)  5. System sends the values directly to the Credential Issuer over HTTPS. (see 5.E1) 6. Credential Issuer validates the values and returns a signed credential (see UC-011). (see 6.E1)  7. System verifies the credential signature against the registry key. (see 7.E1)  8. System stores the credential encrypted and registers its metadata with the backend server. (see 8.E1) 9. System confirms the issuance to the End User. |
| Alternative Flows | 3.A1 End User uploads national identity information:  1. End User uploads the information.  2. System stores it encrypted on the device and uses it as the attribute data.  3. Use case continues at step 4. |
| Exceptions | 4.E1 Invalid or incomplete values:  1. System shows which values are missing or invalid.  2. End User corrects them (return to step 3). 5.E1 Credential Issuer unreachable:  1. System informs the End User.  2. End User retries later (return to step 5) or cancels. 6.E1 Credential Issuer rejects the values:  1. System shows the reason, if one is provided.  2. End User revises the values (return to step 3) or cancels. 7.E1 Signature invalid or issuer not registered:  1. System discards the credential.  2. System informs the End User that issuance failed. 8.E1 Metadata registration fails:  1. System discards the stored credential.  2. System informs the End User that issuance failed.  3. End User retries (return to step 5). |
| Business Rules | BR-003, BR-010, BR-011, BR-018, BR-021 |
| Assumptions | ASM-001, ASM-002 |
| Related Requirements | FR-004, FR-005, FR-006, FR-007, FR-008, FR-012 |

**UC-004: Respond to Verification Request**

| Field | Description |
| --- | --- |
| Use Case ID | UC-004 |
| Use Case Name | Respond to Verification Request |
| Actors | Primary Actor: End User.  Secondary Actor: Service Provider |
| Description | An End User reviews a verification request forwarded from a website and approves it, which generates a proof and sends it through the backend server, or declines it. |
| Trigger | The mobile application receives a push notification for a request relayed by the browser extension. |
| Preconditions | 1. The mobile application is paired with the extension (see UC-002). 2. The Service Provider has created a verification session (see UC-014). |
| Postconditions | 1. The backend server has recorded the outcome (verified, failed, declined, or expired), which the Service Provider backend can retrieve. 2. The outcome is recorded in the End User’s history. |
| Normal Flow | 1. End User receives a notification that names the requesting platform and the requested condition.  2. End User opens the request and reviews it. (see 2.A1, 2.E1)  3. End User selects Approve. 4. System requires in-app authentication. (see 4.E1)  5. System finds a valid stored credential that carries the requested predicate claim. (see 5.E1)  6. System generates a proof on the device that discloses only that claim, with the credential ID, session ID, nonce, and timestamp, signed with the device key. 7. System sends the proof to the backend server, which verifies it (see UC-014) and records the outcome.  8. System records the outcome in the End User’s history. |
| Alternative Flows | 2.A1 End User declines:  1. End User selects Decline.  2. System records the outcome as Declined.  3. System records the outcome in the End User’s history. |
| Exceptions | 2.E1 No response within the response window:  1. System expires the request. 2. System records the outcome as Expired. 4.E1 In-app authentication fails:  1. System does not generate a proof.  2. End User retries (return to step 4) or declines. 5.E1 No valid credential carries the requested claim (missing, expired, or revoked):  1. System informs the End User that the condition cannot be confirmed. 2. System records a failed outcome. |
| Business Rules | BR-004, BR-005, BR-006, BR-014, BR-015, BR-018, BR-020, BR-022 |
| Assumptions | ASM-001, ASM-004 |
| Related Requirements | FR-015, FR-019 to FR-027 |

**UC-005: Manage Credential Wallet**

| Field | Description |
| --- | --- |
| Use Case ID | UC-005 |
| Use Case Name | Manage Credential Wallet |
| Actors | Primary Actor: End User.  Secondary Actor: Credential Issuer |
| Description | An End User views, updates, or deletes credentials in the wallet. Updating an attribute invalidates the credential and requests a new one from the issuer. |
| Trigger | The End User opens the credential wallet. |
| Preconditions | 1. The End User has a registered account (see UC-001).  2. The wallet holds at least one credential (see UC-003). |
| Postconditions | 1. The wallet reflects the End User’s changes.  2. Any credential invalidated during the use case is in the revocation registry. |
| Normal Flow | 1. End User opens the wallet and passes in-app authentication. (see 1.E1) 2. System lists the credentials with category, issuer, status, and expiry.  3. End User selects a credential to update. (see 3.A1, 3.A2)  4. End User changes the underlying attribute value and submits it. (see 4.E1)  5. System invalidates the credential and adds its credential ID to the revocation registry. 6. System sends a new issuance request to the issuer that signed the original credential (see UC-011).  7. System verifies, stores, and registers the new credential. (see 7.E1) |
| Alternative Flows | 3.A1 End User adds a credential:  1. End User selects Add Credential.  2. Use case continues as UC-003.   3.A2 End User deletes a credential:  1. End User selects a credential and confirms deletion.  2. System removes it from the device.  3. System keeps any entry for it in the revocation registry. |
| Exceptions | 1.E1 In-app authentication fails:  1. System does not display the wallet. 4.E1 Invalid value:  1. System shows an inline message.  2. End User corrects it (return to step 4). 7.E1 Issuer rejects the re-issuance request:  1. System informs the End User.  2. End User retries (return to step 4) or cancels. The previous credential remains invalidated. |
| Business Rules | BR-006, BR-012, BR-013, BR-018, BR-020 |
| Assumptions | ASM-002, ASM-004 |
| Related Requirements | FR-009 to FR-016 |

**UC-006: View Verification History**

| Field | Description |
| --- | --- |
| Use Case ID | UC-006 |
| Use Case Name | View Verification History |
| Actors | Primary Actor: End User |
| Description | An End User views a chronological log of past verification requests in the mobile application or the web portal and may delete entries or clear the history. |
| Trigger | The End User opens the verification history. |
| Preconditions | 1. The End User has a registered account (see UC-001).  2. At least one verification request has been received (see UC-004).  3. For the web portal, the End User is signed in (see UC-013). |
| Postconditions | 1. The entries are displayed, or the deleted entries are removed from the End User’s history on both clients. |
| Normal Flow | 1. End User opens the verification history.  2. System retrieves the entries from the backend server and displays them newest first with platform name, requested condition, date and time, and outcome. (see 2.E1)  3. End User selects an entry to delete. (see 3.A1) 4. System removes the entry from the End User’s history. |
| Alternative Flows | 3.A1 End User clears the entire history:  1. End User selects Clear All and confirms.  2. System removes all entries from the End User’s history. |
| Exceptions | 2.E1 Backend server unavailable:  1. System informs the End User and offers a retry. |
| Business Rules | BR-023 |
| Assumptions | ASM-001 |
| Related Requirements | FR-028, FR-029, FR-030 |

**UC-007: Recover Account After Device Loss**

| Field | Description |
| --- | --- |
| Use Case ID | UC-007 |
| Use Case Name | Recover Account After Device Loss |
| Actors | Primary Actor: End User.  Secondary Actor: Credential Issuer |
| Description | An End User who has lost the mobile device recovers the account through the web portal, re-verifies with the issuer, and receives new credentials bound to a new device key. The old device key is revoked. |
| Trigger | The End User selects Account Recovery on the web portal. |
| Preconditions | 1. The End User has a registered account (see UC-001).  2. The End User no longer has the original device. 3. The mobile application is installed on a new device. |
| Postconditions | 1. A new device key is associated with the account.  2. The previous device key is in the revocation registry.  3. New credentials are stored on the new device. |
| Normal Flow | 1. End User selects Account Recovery on the web portal.  2. System asks for the registration email and password.  3. End User enters them. (see 3.E1)  4. System asks the End User to re-verify with the Credential Issuer. 5. End User completes the re-verification, and the web portal sends the data directly to the Credential Issuer. (see 5.E1) 6. Credential Issuer confirms the End User’s identity and returns a signed confirmation. 7. System verifies the signed confirmation against the issuer public key registry and adds the previous device key to the revocation registry. 8. System displays a single-use QR code on the web portal. End User scans it with the mobile application on the new device, which generates a new key pair and sends the public key to the backend server. 9. Credential Issuer checks the signed confirmation and signs new credentials bound to the new device key (see UC-011). 10. System stores and registers the new credentials, confirms the recovery on screen, and sends a confirmation email. |
| Alternative Flows | None |
| Exceptions | 3.E1 Incorrect email or password:  1. System informs the End User.  2. End User retries (return to step 3) or cancels. 5.E1 Credential Issuer cannot confirm the identity:  1. System informs the End User that recovery failed.  2. End User retries (return to step 5) or cancels. The account stays unchanged. |
| Business Rules | BR-002, BR-007, BR-024 |
| Assumptions | ASM-001, ASM-002 |
| Related Requirements | FR-002, FR-007, FR-037 |

**UC-008: Register and Configure Verification Requirements**

| Field | Description |
| --- | --- |
| Use Case ID | UC-008 |
| Use Case Name | Register and Configure Verification Requirements |
| Actors | Primary Actor: Service Provider |
| Description | A Service Provider registers on the web portal with an email address and password and selects the predicate claims it requires from the catalog. |
| Trigger | The Service Provider selects Register on the web portal. |
| Preconditions | 1. No account exists for the Service Provider’s email address. |
| Postconditions | 1. The Service Provider account is stored.  2. The selected requirements are stored and apply to later verification sessions. |
| Normal Flow | 1. Service Provider selects Register and then the Service Provider role.  2. System displays a form for platform name, email address, and password. 3. Service Provider submits the details. (see 3.E1, 3.E2)  4. System validates the details, creates the account, and sends a confirmation email.  5. System logs the Service Provider in and displays the dashboard.  6. Service Provider selects Configure Verification Requirements.  7. Service Provider selects the required predicate claims from the catalog. 8. System stores the requirements. |
| Alternative Flows | None |
| Exceptions | 3.E1 Email address already registered:  1. System informs the Service Provider.  2. Service Provider enters a different address (return to step 3) or cancels. 3.E2 Invalid or incomplete input:  1. System shows which fields are invalid.  2. Service Provider corrects them (return to step 3). |
| Business Rules | BR-008, BR-021 |
| Assumptions | None |
| Related Requirements | FR-035, FR-039, FR-041 |

**UC-009: Generate and Rotate API Key**

| Field | Description |
| --- | --- |
| Use Case ID | UC-009 |
| Use Case Name | Generate and Rotate API Key |
| Actors | Primary Actor: Service Provider |
| Description | A Service Provider generates an API key for its backend integration and may later rotate it. |
| Trigger | The Service Provider selects Manage API Keys on the dashboard. |
| Preconditions | 1. The Service Provider has a registered account (see UC-008). |
| Postconditions | 1. A valid API key exists for the Service Provider.  2. If the key was rotated, the previous key is invalid. |
| Normal Flow | 1. Service Provider selects Generate API Key. (see 1.A1) 2. System generates a key and displays it once.  3. Service Provider stores the key for its backend. |
| Alternative Flows | 1.A1 Service Provider rotates the key:  1. Service Provider selects Rotate API Key.  2. System generates a new key and invalidates the previous key immediately.  3. System displays the new key once. |
| Exceptions | None |
| Business Rules | BR-009 |
| Assumptions | ASM-003 |
| Related Requirements | FR-040 |

**UC-010: Monitor Verification Logs**

| Field | Description |
| --- | --- |
| Use Case ID | UC-010 |
| Use Case Name | Monitor Verification Logs |
| Actors | Primary Actor: Service Provider |
| Description | A Service Provider views the log of verification sessions from its integration and copies the integration snippet. |
| Trigger | The Service Provider opens the dashboard. |
| Preconditions | 1. The Service Provider has a registered account (see UC-008). |
| Postconditions | 1. The log and the snippet are displayed. |
| Normal Flow | 1. Service Provider opens the dashboard.  2. System displays the log with time, session ID, requested condition, and outcome for each verification.  3. System displays the integration snippet. |
| Alternative Flows | None |
| Exceptions | None |
| Business Rules | None |
| Assumptions | None |
| Related Requirements | FR-042 |

**UC-011: Issue**** Digitally**** Signed Credential**

| Field | Description |
| --- | --- |
| Use Case ID | UC-011 |
| Use Case Name | Issue Digitally Signed Credential |
| Actors | Primary Actor: Credential Issuer. Secondary Actor: End User |
| Description | A Credential Issuer receives attribute values or a re-issuance request from the End User’s mobile application, validates them, and returns a signed credential. |
| Trigger | The mobile application sends an attribute submission or re-issuance request to the Credential Issuer. |
| Preconditions | 1. The Credential Issuer is registered in the issuer public key registry. 2. A request has been sent (see UC-003, UC-005, or UC-007). |
| Postconditions | 1. A signed credential is returned to the mobile application, or the request is rejected. |
| Normal Flow | 1. Credential Issuer receives the values from the mobile application. 2. Credential Issuer validates the values. (see 2.E1)  3. Credential Issuer signs a credential in SD-JWT format with its RSA private key, with the predicate claims, a unique credential ID, and an expiry.  4. Credential Issuer returns the credential to the mobile application. |
| Alternative Flows | None |
| Exceptions | 2.E1 Validation fails:  1. Credential Issuer rejects the request and returns the reason, if available. |
| Business Rules | BR-003, BR-018, BR-021 |
| Assumptions | ASM-002 |
| Related Requirements | FR-004, FR-005, FR-007 |

**UC-012: Revoke Issued Credential**

| Field | Description |
| --- | --- |
| Use Case ID | UC-012 |
| Use Case Name | Revoke Issued Credential |
| Actors | Primary Actor: Credential Issuer.  Secondary Actor: End User |
| Description | A Credential Issuer that has decided a credential is no longer valid sends a signed revocation request. The backend server verifies it, adds the credential to the revocation registry, and the End User is notified. |
| Trigger | The Credential Issuer sends a signed revocation request for a credential it issued. |
| Preconditions | 1. The Credential Issuer is registered in the issuer public key registry.  2. The credential was issued by this issuer and registered with the backend server. |
| Postconditions | 1. The credential ID is in the revocation registry.  2. The End User is notified and the wallet shows the credential as Revoked. |
| Normal Flow | 1. Credential Issuer sends a revocation request that names the credential ID, signed with its RSA private key.  2. System verifies the signature against the registry key. (see 2.E1)  3. System confirms that this issuer signed the named credential. (see 3.E1)  4. System adds the credential ID to the revocation registry. 5. System notifies the End User and the wallet shows the credential as Revoked.  6. System confirms the revocation to the Credential Issuer. |
| Alternative Flows | None |
| Exceptions | 2.E1 Invalid signature or unregistered issuer:  1. System rejects the request and logs it.  3.E1 Issuer did not sign the credential, or the credential ID is unknown: 1. System rejects the request and logs it. |
| Business Rules | BR-006, BR-019 |
| Assumptions | ASM-002 |
| Related Requirements | FR-017, FR-018 |

**UC-013: Sign In to Web Portal**

| Field | Description |
| --- | --- |
| Use Case ID | UC-013 |
| Use Case Name | Sign In to Web Portal |
| Actors | Primary Actor: End User |
| Description | An End User signs in to the web portal by scanning a QR code with the mobile application, which signs a challenge with the device key. |
| Trigger | The End User selects the End User role on the web portal. |
| Preconditions | 1. The End User has a registered account and a device key (see UC-001). |
| Postconditions | 1. The End User is signed in and the User dashboard is displayed. |
| Normal Flow | 1. End User opens the web portal and selects the End User role.  2. System displays a QR code that carries a challenge.  3. End User scans the code with the mobile application. (see 3.E1)  4. Mobile application signs the challenge with the device key.  5. System verifies the signature against the stored public key. (see 5.E1) 6. System signs the End User in and displays the User dashboard. |
| Alternative Flows | None |
| Exceptions | 3.E1 QR code expired or already used:  1. System shows a new code (return to step 2). 5.E1 Invalid signature or unknown device:  1. System refuses the sign-in and informs the End User. |
| Business Rules | BR-002, BR-016 |
| Assumptions | ASM-001 |
| Related Requirements | FR-035, FR-036, FR-038 |

**UC-014: Request Verification**

| Field | Description |
| --- | --- |
| Use Case ID | UC-014 |
| Use Case Name | Request Verification |
| Actors | Primary Actor: Service Provider.  Secondary Actor: End User |
| Description | A Service Provider’s backend creates a verification session with its API key, the website presents the request, and after the End User responds the Service Provider backend retrieves the outcome from NexusID and grants or denies access. |
| Trigger | An End User reaches a point on the Service Provider’s website that requires verification. |
| Preconditions | 1. The Service Provider has an account, an API key, and configured requirements (see UC-008, UC-009).  2. The website embeds the integration snippet. |
| Postconditions | 1. The outcome is stored in the Service Provider log and the End User’s history.  2. The website receives the result from the Service Provider backend and grants or denies access. |
| Normal Flow | 1. Service Provider backend sends a session request with the requested predicate claim, authenticated with its API key. (see 1.E1, 1.E2)  2. System validates the key and the predicate, generates a session ID and a nonce, stores the session, and returns them to the Service Provider backend.  3. Website presents the request through the integration snippet, and the extension relays it (see UC-004) and shows that the request was sent to the phone. 4. System verifies the End User’s proof by checking the device signature, the issuer signature, the nonce and session ID, the timestamp, the credential expiry, and the revocation status, and records the outcome. (see 4.A1, 4.E1)  5. Service Provider backend retrieves the outcome with its API key.  6. Extension displays the result, and the website receives it from the Service Provider backend and grants or denies access. |
| Alternative Flows | 4.A1 End User declines or the request expires:  1. System records the Declined or Expired outcome.  2. Use case continues at step 5. |
| Exceptions | 1.E1 Invalid or rotated API key:  1. System rejects the request. 1.E2 Predicate not configured for this Service Provider:  1. System rejects the request. 4.E1 Any check fails:  1. System rejects the proof and records a failed outcome with a reason. 2. Use case continues at step 5. |
| Business Rules | BR-003, BR-005, BR-006, BR-015, BR-018, BR-021, BR-022 |
| Assumptions | ASM-003, ASM-005 |
| Related Requirements | FR-032 to FR-034, FR-043, FR-044, FR-045 |

## 3.4 Event Response Table

The verification cycle is driven by system events more than by user actions. Table 3.2 lists each event, the system state in which it occurs, and the required response.

***Table 3.2: Event-Response Table for NexusID***

| Event | System State | Response |
| --- | --- | --- |
| A website presents a verification request | The Service Provider has created a session | The extension detects the request, extracts the session ID, nonce, platform, and requested condition, and relays them to the backend server. |
| The backend server receives a relayed request | Session unknown or nonce does not match | The backend server rejects the request, sends nothing to the End User, and logs the event. |
| The backend server receives a relayed request | Session and nonce valid | The backend server sends a push notification to the paired device. |
| The notification is delivered | Request pending | The mobile application shows the platform and the requested condition, and shows the time left in the response window. |
| The End User selects Approve | Request pending | The mobile application asks for in-app authentication. |
| In-app authentication fails | Approval pending | No proof is generated. The End User may retry or decline. |
| In-app authentication succeeds | Approval confirmed | Proof generation starts. |
| The End User selects Decline | Request pending | The backend server records the outcome as Declined and makes it available to the Service Provider backend, the history records Declined, and the extension shows the result. |
| The response window expires | Request pending | The request expires, the backend server records the outcome as Expired and makes it available to the Service Provider backend, the history records Expired, and the extension shows the result. |
| No valid credential carries the requested claim | Proof generation started | Proof generation stops, the End User is informed, and a failed outcome is recorded for the session. |
| A valid credential carries the requested claim | Proof generation started | The mobile application generates the proof with the credential ID, session ID, nonce, and timestamp, and signs it with the device key. |
| The proof is generated | Proof signed | The mobile application sends the proof to the backend server. |
| The backend server receives the proof | Proof in transit | The backend server verifies the device signature, the issuer signature against the registry key, the nonce and session ID, the timestamp, the credential expiry, and the revocation registry. |
| A signature is invalid | Verification in progress | The backend server rejects the proof and records a failed outcome. |
| The nonce was already used, or the session ID does not match | Verification in progress | The backend server rejects the proof as a replay and records a failed outcome. |
| The timestamp is older than the proof validity window | Verification in progress | The backend server rejects the proof as expired and records a failed outcome. |
| The credential has expired, or its credential ID or the device key is in the revocation registry | Verification in progress | The backend server rejects the proof and records a failed outcome. |
| All checks pass | Verification in progress | The backend server records a verified outcome with the condition name, the proof hash, and the issuer, and stores no claim value. |
| An outcome is recorded | Outcome stored | The backend server makes it available to the Service Provider backend, updates the End User’s history, and makes it available to the extension, which retrieves it by polling and displays it. |
| The Credential Issuer sends a revocation request with a valid signature for a credential it issued | Credential registered | The backend server adds the credential ID to the revocation registry and notifies the End User. |
| A revocation request has an invalid signature or names a credential the issuer did not sign | Credential registered or unknown | The backend server rejects the request and logs it. |
| The End User updates an attribute that underlies a credential | Credential valid | The mobile application invalidates the credential, its ID is added to the revocation registry, and a re-issuance request is sent to the issuer. |
| Account recovery completes | Previous device key active | The previous device key is added to the revocation registry. |

## 3.5 Business Rules

***Table 3.3: Business Rules for NexusID***

| BR ID | Business Rule | Source or Rationale | Related FR or UC | Priority |
| --- | --- | --- | --- | --- |
| BR-001 | The email address shall be unique across all End User accounts. | Account identification | FR-001; UC-001 | High |
| BR-002 | A QR code shall be single-use and shall expire after the QR validity window if not scanned. | Prevents reuse of a pairing or sign-in code | FR-003, FR-031, FR-036; UC-002, UC-007, UC-013 | High |
| BR-003 | A credential shall be valid only if it is signed by an issuer listed in the issuer public key registry. | Trust model | FR-004, FR-007, FR-044; UC-003, UC-011, UC-014 | High |
| BR-004 | No proof shall be generated or transmitted without explicit End User approval. | User control of personal data | FR-021; UC-004 | High |
| BR-005 | Every verification session shall have a single-use nonce generated by the backend server. Every proof shall include the credential ID, the session ID, the nonce, and a timestamp. A nonce shall be accepted once only. | Replay prevention | FR-026, FR-032, FR-043, FR-044; UC-004, UC-014 | High |
| BR-006 | An invalidated or revoked credential shall not be used to generate a proof, and a proof from it shall be rejected. | Accuracy of verification results | FR-009, FR-013, FR-018, FR-025, FR-044; UC-004, UC-005, UC-012, UC-014 | High |
| BR-007 | The previous device key shall be added to the revocation registry when an account is recovered. | A lost device must not keep producing valid proofs | FR-037, FR-044; UC-007 | High |
| BR-008 | The email address shall be unique across all Service Provider accounts. | Account identification | FR-039; UC-008 | High |
| BR-009 | Rotating an API key shall invalidate the previous key immediately. | Limits exposure of a leaked key | FR-040; UC-009 | High |
| BR-010 | Submitted attributes shall be sent only to the issuer registered for that attribute category. | Correct issuer and data minimization | FR-004, FR-006; UC-003 | High |
| BR-011 | Uploaded national identity information shall be stored only in encrypted form on device and shall never be sent to the backend. | Protects raw personal data | FR-008; UC-003 | Medium |
| BR-012 | Deleting a credential shall not remove its entry from the revocation registry. | A revoked credential must stay revoked | FR-011; UC-005 | Medium |
| BR-013 | A re-issuance request shall be sent to the issuer that signed the original credential. | Continuity of trust | FR-014; UC-005 | Medium |
| BR-014 | Proof generation shall take place on the End User’s device. | Raw data never leaves the device | FR-026; UC-004 | High |
| BR-015 | The backend server shall use a proof only to verify it and shall store only the outcome, the condition name, the proof hash, and the issuer. It shall never store claim values. | Trust model and data minimization | FR-027, FR-044, FR-045; UC-004, UC-014 | High |
| BR-016 | The web portal shall accept an End User sign-in only with a valid signature from the device key. | Passwordless authentication tied to the device key | FR-036; UC-013 | High |
| BR-017 | The device private key shall never be exported, transmitted, or accessible outside Android Keystore. | Key protection | FR-002; UC-001 | High |
| BR-018 | Every credential shall carry a unique credential ID and an expiry. The default validity is 365 days. An expired credential shall not be used. | Limits the lifetime of stale claims | FR-007, FR-016, FR-025, FR-044; UC-003, UC-004, UC-011, UC-014 | High |
| BR-019 | The backend server shall accept a revocation request only if it is signed by the issuer that signed the credential. Revocation is permanent. | Only the issuer may revoke its own credentials | FR-017; UC-012 | Medium |
| BR-020 | In-app authentication shall be required to display credentials and to approve a verification request. | Theft mitigation | FR-010, FR-015, FR-021; UC-004, UC-005 | High |
| BR-021 | Only predicate claims from the catalog shall be issued, configured, requested, or disclosed. | Fixed set of issuer-signed conditions | FR-005, FR-006, FR-025, FR-041, FR-043; UC-003, UC-008, UC -011, UC-014 | High |
| BR-022 | Time windows are system parameters with these defaults: QR validity 120 seconds, verification response window 120 seconds, measured from session creation, proof validity 60 seconds. | Testable limits that can be tuned | FR-024, FR-031, FR-044; UC-002, UC-004, UC-014 | Medium |
| BR-023 | Deleting verification history shall remove the End User’s own records only, not the Service Provider log or the audit log. | Each party keeps its own records | FR-028, FR-030; UC-006 | Low |
| BR-024 | Account recovery shall require the registration email and password and successful issuer re-verification. | Recovery without the lost device must still be authenticated | FR-037; UC-007 | High |

## 3.6 Non-Functional Requirements

Each non-functional requirement states a measurable target and the method used to verify it. Table 3.4 to Table 3.9 group the requirements by quality attribute. IDs are global and persistent, so the IDs inside one table are not always consecutive.

***Table 3.4: Reliability Requirements***

| ID | Requirement | Measurement or Target | Verification Method |
| --- | --- | --- | --- |
| NFR-001 | The system shall complete verification cycles without an internal failure. A failure is an inability to deliver a notification, generate a proof, or transmit a proof because of an internal error. Network loss and End User inaction are excluded. | At least 98% of cycles complete | 100 scripted verification cycles in the test environment, with failures counted from the logs |
| NFR-002 | If proof generation or transmission fails, the system shall show an error message in the mobile application. | Within 5 seconds of the failure being detected | Forced failures with the display time measured |
| NFR-003 | The system shall log every internal error during credential issuance, proof generation, and proof transmission, with a timestamp and the stage. | 100% of injected errors logged with both fields | Fault injection followed by log inspection |

***Table 3.5: Usability Requirements***

| ID | Requirement | Measurement or Target | Verification Method |
| --- | --- | --- | --- |
| NFR-004 | An End User shall be able to approve or decline a request from the request screen with a single tap on the control. Approval is followed only by the in-app authentication prompt. | At most 2 interactions to approve and 1 to decline | Walkthrough with at least 5 testers, counting interactions |
| NFR-005 | The system shall show the platform name and the requested condition in plain, non-technical language. | No cryptographic term (such as SD-JWT, nonce, or hash) on the request screen, and at least 4 of 5 testers state correctly what is being requested | Screen inspection and a short review with 5 testers |
| NFR-006 | A first-time Service Provider shall be able to register and save at least one verification requirement. | Within 10 minutes from account creation to the first saved requirement | Timed task with at least 3 testers |
| NFR-026 | Text and controls in the mobile application and the web portal shall remain legible. | Contrast ratio of at least 4.5:1 on every screen | Contrast checker run on each screen |

***Table 3.6: Performance Requirements***

| ID | Requirement | Measurement or Target | Verification Method |
| --- | --- | --- | --- |
| NFR-007 | The system shall deliver a push notification to the paired mobile application after the extension relays a verification request. | At least 95% of notifications within 3 seconds over a 4G or faster connection | 50 timed requests using backend and device timestamps |
| NFR-008 | Proof generation, measured from successful in-app authentication to the signed proof, shall complete on a supported Android device. | At least 95% of generations within 2 seconds | 50 timed generations on the target device |
| NFR-009 | The verification cycle, measured from End User approval to the outcome being recorded at the backend server, shall complete. | At least 95% of cycles within 10 seconds over a 4G connection | 50 timed end-to-end cycles with a test Service Provider integration |
| NFR-020 | After a revocation request is accepted, the system shall notify the End User. | At least 95% of notifications within 10 seconds | 20 timed revocations |
| NFR-025 | The backend server shall support concurrent verification sessions without exceeding the targets of NFR-007 and NFR-009. | At least 50 concurrent sessions | Scripted load test |

***Table 3.7: Security Requirements***

| ID | Requirement | Measurement or Target | Verification Method |
| --- | --- | --- | --- |
| NFR-010 | The system shall return to the Service Provider only the verification outcome, never the claim values behind it, and the backend server shall store no claim values. | 0 claim values in any outcome returned to a Service Provider, and 0 claim values in database records and logs | Inspect the outcome responses, the database, and the logs after 20 test verifications |
| NFR-011 | Every proof shall contain a single-use nonce so that a replayed proof is detected. | 100% of proofs contain the nonce and 100% of replayed proofs are rejected | Replay test: submit the same proof twice and check that the second is rejected |
| NFR-012 | Every proof shall contain a timestamp, and a proof older than the proof validity window shall be rejected. | 100% of proofs older than 60 seconds (the default) rejected | Submit proofs aged 59 and 61 seconds and check the result |
| NFR-013 | A proof whose credential ID or device key is in the revocation registry shall be rejected by the backend server. | 100% of such proofs rejected, from the moment the entry is added | Revoke a credential, submit a proof, and check the rejection |
| NFR-014 | The End User’s private key shall be generated and stored only in hardware-backed Android Keystore. | Key not exportable and 0 successful extraction attempts | Check the key attributes through the Android Keystore API and attempt an export on a test device |
| NFR-015 | Every proof shall carry an RSA signature and SHA-256 digests so that any alteration is detected. | 100% of altered proofs fail verification | Alter one byte in each part of a proof and verify it |
| NFR-016 | Stored credentials shall be encrypted at rest. | 100% of stored credential records unreadable without the Keystore-protected key | Inspect the application storage on a test device |
| NFR-017 | Credentials shall not be displayed, and requests shall not be approved, without successful in-app authentication. | 100% of attempts without authentication denied | Test with failed and cancelled authentication |
| NFR-018 | Passwords and API keys shall be stored only as hashes. | 0 plaintext passwords or API keys in the database | Database inspection after creating test accounts and keys |
| NFR-019 | The backend server shall limit the request rate of each Service Provider to reduce the risk of denial of service. | Requests above 60 per minute per Service Provider rejected | Scripted burst of 120 requests in one minute |

***Table 3.8: Maintainability Requirements***

| ID | Requirement | Measurement or Target | Verification Method |
| --- | --- | --- | --- |
| NFR-021 | A new Credential Issuer shall be addable without code changes. | 0 code changes, and the new issuer’s credentials accepted after one registry entry | Add a test issuer entry, then issue and verify a credential |
| NFR-022 | Every backend REST endpoint shall be documented. | 100% of endpoints listed in Section 5.3 with method, authentication, request, response, and errors | Compare Section 5.3 with the route list |
| NFR-023 | Backend business logic shall be covered by automated tests. | At least 70% statement coverage of the business logic modules | Coverage report from the test runner |

***Table 3.9: Compatibility Requirements***

| ID | Requirement | Measurement or Target | Verification Method |
| --- | --- | --- | --- |
| NFR-024 | The web portal shall work on current versions of Chrome, Firefox, and Edge and at screen widths from 360 px to 1920 px. | 100% of portal functional tests pass on each browser, with no horizontal scrolling at 360 px | Run the portal functional tests on each browser and width |

## 3.7 External Interface Requirements

### 3.7.1. User Interface Requirements

- UI-001: The mobile application, browser extension, and web portal shall share one visual identity, including color scheme, typography, and icons.

- UI-002: The mobile application shall show each incoming verification request on one focused screen that shows only the requesting platform and the requested condition, with Approve and Decline controls.

- UI-003: The system shall show credential status with both a color and a text label, so that status is never conveyed by color alone.

- UI-004: The web portal shall show a consistent header and navigation menu on every page for both roles.

- UI-005: The system shall show error and validation messages inline, next to the relevant field or action.

- UI-006: The web portal shall be usable on desktop and mobile browser resolutions without loss of functionality.

- UI-007: The system shall use a distinct, consistent label for each attribute category so that credential types can be told apart at a glance.

- UI-008: The system shall present notifications and messages in plain language, with the same wording for the same event on every component.

- UI-009: The user interface of the prototype shall be in English only.

- UI-010: Mockups in this document are conceptual until the implemented screens are shown in Chapter 5.

### 3.7.2. Software Interfaces

- SI-001: PostgreSQL. The backend server shall connect to PostgreSQL 16 through Prisma to store the data defined in Section 4.4.

- SI-002: Chrome Extension API. The browser extension shall use the Chrome Extension API to detect verification requests and to show browser notifications.

- SI-003: Credential Issuer service. 

SI-003.1: The mobile application shall send attribute values directly to the issuer endpoint listed in the issuer public key registry and shall receive a signed SD-JWT credential. 

SI-003.2: The backend server shall accept revocation requests signed by a Credential Issuer through a programmatic interface.

- SI-004: Service Provider backend systems. 

SI-004.1: The backend server shall accept verification session requests authenticated with an API key and shall return the session ID and nonce.

SI-004.2: The backend server shall return the verification outcome for a session to the Service Provider backend that created it.

- SI-005: Node.js and Express.js. The backend server shall be implemented with Node.js 20 or later and Express.js 5 and shall expose the interfaces above.

- SI-006: Push notification service. The backend server shall use Firebase Cloud Messaging to deliver push notifications to the mobile application.

### 3.7.3. Hardware Interfaces

- HI-001: The mobile application shall use the device camera to scan QR codes for pairing and for web portal sign-in.

- HI-002: The mobile application shall use hardware-backed Android Keystore to generate and use the device key and to protect the credential encryption key. The keys shall not leave the secure hardware.

- HI-003: The mobile application shall use the operating system notification services to receive and show verification requests.

- HI-004: The mobile application shall use the device network hardware (Wi-Fi or mobile data) and standard TCP/IP communication.

- HI-005: The mobile application shall use the device fingerprint sensor, face recognition, or PIN prompt for in-app authentication.

- HI-006: The system shall require no hardware beyond a standard Android smartphone for the End User and a standard desktop or laptop for the Service Provider.

### 3.7.4. Communications Interfaces

- CI-001: The system shall send an email to a new End User or Service Provider confirming that the account was created.

- CI-002: The system shall use HTTPS with TLS 1.3 for all communication between the mobile application, browser extension, web portal, Credential Issuer services, Service Provider backends, and the backend server, terminated at the reverse proxy.

- CI-003: The system shall deliver push notifications through the service named in SI-006.

- CI-004: The system shall expose a RESTful API over HTTPS for Service Provider backends and Credential Issuers.

- CI-005: The web portal shall be reachable in standard web browsers over HTTPS without additional client software.

- CI-006: The system shall send an email to the End User confirming that account recovery is complete and that the previous device key is revoked.

***Table 3.10: Interface Summary for NexusID***

| Interface ID | Interface Type | External Element | Data or Interaction | Protocol or Standard | Error Handling |
| --- | --- | --- | --- | --- | --- |
| SI-001 | Software | PostgreSQL 16 | Storage of backend data | Prisma client over TCP | Retry once, then return a server error and log it |
| SI-002 | Software | Chrome Extension API | Request detection and browser notifications | Chrome Extension API | Show a message in the extension if detection or display fails |
| SI-003.1 | Software | Credential Issuer | Attribute values out, signed credential back | HTTPS (TLS 1.3), REST, SD-JWT | Show the issuer’s reason or a retry message |
| SI-003.2 | Software | Credential Issuer | Signed revocation request in | HTTPS (TLS 1.3), REST, RSA signature | Reject and log invalid requests |
| SI-004 | Software | Service Provider backend | Session creation and outcome retrieval | HTTPS (TLS 1.3), REST, API key | Reject invalid keys and requests with an error code |
| SI-006 | Software | Push notification service | Push notifications to the mobile application | Service protocol over HTTPS | Log the failure and show the pending request on the next app open |
| HI-001 | Hardware | Device camera | QR code scanning | Android camera API | Show a message and allow a retry |
| HI-002 | Hardware | Android Keystore | Key generation and signing | Android Keystore API | Stop the operation and show an error message |
| HI-005 | Hardware | Biometric sensor or PIN prompt | In-app authentication | Android authentication API | Deny access and allow a retry |
| CI-001 | Communication | Email service | Account and recovery confirmations | SMTP over TLS | Log the failure and continue the operation |

## 3.8 Chapter Summary

This chapter specified NexusID in 45 functional requirements, 14 use cases, an event-response table for the verification cycle, 24 business rules, 26 non-functional requirements with measurable targets and verification methods, and the user, software, hardware, and communication interfaces. Chapter 4 turns these requirements into the architecture, design models, data design, interface design, security design, and sprint plan.

# Chapter 4: System Design

This chapter turns the requirements of Chapter 3 into the design of NexusID. It states the design methodology and process model, the architecture, the design models, the data design, the human interface, the security, error handling and logging design, and the risk analysis and sprint plan.

## 4.1 Design Methodology and Software Process Model

NexusID is designed with an object-oriented methodology. The domain contains entities that hold data and behave differently depending on their state. A credential is issued, then becomes expired or revoked, and cannot be used in either state. A verification session is created, answered, and ends in exactly one outcome. Object-oriented design gives each of these entities a class with its own attributes and operations, and the use cases of Chapter 3 map directly onto them. The mobile application, web portal, and backend server are written in TypeScript and share one set of type definitions for credentials, proofs, and sessions. On the backend, each service is a class with one responsibility. Route handlers only validate input and call a service.

A procedural or data-flow design was not chosen because the verification cycle is driven by state changes of long-lived entities, not by transformation of a data stream.

The team follows Scrum with two-week sprints. The product backlog is the functional requirement catalogue (Table 3.1), ordered by priority and dependency. A plan-driven model was rejected because it delays the integration of the four components until late and does not absorb scope changes. Table 4.1 links the project characteristics to this choice

***Table 4.1: Project Characteristics and the Process Response***

| Project Characteristic | Consequence | How Scrum Responds |
| --- | --- | --- |
| Requirements changed after the committee review (Application Evaluation and Review History). | Requirements can still change. | The backlog is reordered at every sprint planning. No full plan is fixed in advance. |
| Four components must work together: phone, extension, portal, and backend. | Integration defects appear late if each component is finished alone. | Each sprint delivers a working path across components, and an integration check closes every sprint. |
| Cryptography and Android Keystore are the highest technical risks. | A late discovery would damage the schedule. | Risk-driven order: pairing, key handling, proof generation, and revocation are built first (Section 4.7). |
| The team has three members and each owns modules. | Heavy process and specialist roles are not practical. | Light Scrum with the practices in Table 4.2. |
| The dates are fixed. | Time is the fixed constraint and scope is the variable. | Sprints are time-boxed. The backlog is ordered by priority, so High requirements are finished first and Medium and Low items move when a sprint slips. |

Module ownership follows the project proposal. Hussain Abdullah owns MOD-1 and MOD-2, Safi ur Rehman owns MOD-3 to MOD-5, Khuzaifa Baseer owns MOD-6 and MOD-7, and the three members split MOD-8 as defined in the proposal.

***Table 4.2: Scrum Practices Adopted***

| Element | Use in NexusID |
| --- | --- |
| Product backlog | The functional requirement catalogue with High, Medium, or Low priority (Section 2.5) and dependencies. Each item carries its requirement ID. |
| Sprint | Two weeks. The sprint goal is a working end-to-end slice, not a finished component. |
| Sprint planning | The team selects items by priority and dependency and assigns each to its module owner. |
| Team sync | A short regular sync during the sprint to unblock integration between components. |
| Sprint review | The working slice is demonstrated to the team and shown to the Project Supervisor at milestones. |
| Retrospective | Held at the end of each sprint. The risk table in Section 4.7 is updated afterwards. |
| Definition of Done | The change is merged through a feature branch after review by another member. Automated tests cover the business logic. The commit references the requirement ID. The traceability matrix row is updated |

## 4.2 Architectural Design

NexusID uses a layered client-server architecture. The mobile application, browser extension, and web portal are the clients. The backend server is the single server that the clients and the Service Provider backends call. The Credential Issuer services run as separate small services beside it. Fig. 4.1 shows the system at its simplest.

Fig. 4.1: Box-and-Line View of NexusID

The backend server sits between the clients and the data. It routes requests and notifications, verifies proofs, and keeps the registries. The mobile application sends attributes directly to the Credential Issuer services, so the backend server never receives attribute values (BR-010, BR-015). The extension relays requests and retrieves results, and it never handles proofs.

### 4.2.1 Architecture Style

The layered client-server style fits three needs of the project. Responsibilities stay separated, so each of the three team members can work on a different layer. The business rules (BR-001 to BR-024) live in one place, the service layer, so they are written once and tested once (NFR-023). A new issuer is added through a registry entry without touching the layers (NFR-021). Table 4.3 defines the layers and the rule each layer follows.

***Table 4.3: Layers of the Backend Architecture***

| Layer | Contents | Responsibility | Rule |
| --- | --- | --- | --- |
| Presentation | Mobile application, extension, web portal | Screens, user input, and device features such as camera, Android Keystore, and notifications. | Calls the API layer only and never reaches the database. |
| API | Express routes and middleware | Authentication (device challenge, portal session, API key), input validation, rate limiting, and error responses. | Route handlers contain no business logic. |
| Service | CMP-013 to CMP-023 | The business rules. | Services call each other through public methods and reach data only through the data access layer. |
| Data access | Prisma client | Queries, transactions, and constraints. | Contains no business logic. |
| Data | PostgreSQL 16 | Persistent storage of the data in Section 4.4. | Reached only through the data access layer. |

One deliberate exception applies on the phone. Credential storage and proof generation stay inside the mobile application, because raw credential data never leaves the device (BR-014). 

Fig. 4.2 shows the layers and where the Credential Issuer services and the shared SD-JWT library sit.

Fig. 4.2: Layered View of NexusID

The three clients call the API layer over HTTPS. The API layer calls the service layer, which uses the data access layer and the database below it. The issuer services are outside the layers. The mobile application calls them directly, and they call the API layer only to send signed revocation requests. The SD-JWT library is shared by the phone, the services, and the issuers.

### 4.2.2 Decomposition

Table 4.4 lists the components of NexusID. Component IDs are persistent and are used in the design models of Section 4.3.

***Table 4.4: Component Catalogue***

| ID | Component | Module | Responsibility | Main Requirements |
| --- | --- | --- | --- | --- |
| CMP-001 | Mobile Onboarding and Pairing | MOD-1 | Registration, key generation request, QR scanning for pairing and portal sign-in, attribute entry, identity upload, and profile editing. | FR-001, FR-002, FR-003, FR-006, FR-008, FR-009, FR-036 |
| CMP-002 | Mobile Credential Wallet | MOD-2 | Credential list with status Valid, Expired, or Revoked, add, update, delete, invalidation, and re-issuance. | FR-007, FR-010, FR-011, FR-013, FR-014, FR-016, FR-018 |
| CMP-003 | Mobile Request and Approval | MOD-3, MOD-4 | Receives the notification, shows the request summary, and handles approve, decline, and expiry. | FR-019 to FR-024 |
| CMP-004 | Mobile Proof Generator | MOD-5 | Selects a valid credential, creates and signs the SD-JWT proof, and submits it. | FR-025, FR-026, FR-027 |
| CMP-005 | Mobile History View | MOD-6 | Lists history entries, shows their details, and deletes entries. | FR-028, FR-029, FR-030 |
| CMP-006 | Mobile Security Service | MOD-1, MOD-2, MOD-5 | Android Keystore access, credential encryption, encrypted SQLite storage, and in-app authentication. | FR-002, FR-012, FR-015 |
| CMP-007 | Extension Content Script | MOD-7 | Detects a verification request on a page and extracts the session ID, nonce, platform, and condition. | FR-032 |
| CMP-008 | Extension Service Worker | MOD-7 | Relays the request to the backend, polls for the outcome, and raises browser notifications. | FR-032, FR-033, FR-034 |
| CMP-009 | Extension Popup | MOD-7 | Shows the pairing QR code, pairing status, and the last result. | FR-003, FR-031, FR-034 |
| CMP-010 | End User Portal | MOD-6, MOD-8 | Role selection, QR sign-in, dashboard, pairing revocation, history, and account recovery. | FR-035, FR-036, FR-037, FR-038 |
| CMP-011 | Service Provider Portal | MOD-8 | Registration, login, requirement configuration, API keys, verification log, and integration snippet. | FR-035, FR-039 to FR-042 |
| CMP-012 | API Layer | MOD-8 | Express routes, validation, authentication middleware, rate limiting, and error responses. | FR-043, NFR-019, NFR-022 |
| CMP-013 | Account and Device Service | MOD-1, MOD-8 | End User accounts, password hashing, device records and public keys, and device key replacement. | FR-001, FR-002, FR-037 |
| CMP-014 | Pairing and Challenge Service | MOD-1, MOD-7, MOD-8 | Single-use QR codes and challenges for pairing and portal sign-in, signature checks, and pairing records. | FR-003, FR-031, FR-036, FR-038 |
| CMP-015 | Issuer Registry Service | MOD-1 | Stores each issuer with its attribute category, endpoint, and public key, publishes the registry, and checks issuer signatures. | FR-004 |
| CMP-016 | Credential Metadata Service | MOD-1, MOD-2 | Stores credential ID, issuer, category, expiry, and owning device. Stores no attribute values. | FR-007, FR-013, FR-017 |
| CMP-017 | Revocation Service | MOD-2, MOD-8 | Maintains the revocation registry and adds entries for invalidated credentials, replaced device keys, and verified issuer requests. | FR-013, FR-017, FR-018, FR-037, FR-044 |
| CMP-018 | Service Provider Service | MOD-8 | Service Provider accounts, hashed API keys, rotation, and verification requirements. | FR-039, FR-040, FR-041 |
| CMP-019 | Session Service | MOD-8 | Creates sessions, generates the session ID and single-use nonce, accepts the relayed request, and enforces the response window. | FR-024, FR-032, FR-043 |
| CMP-020 | Verification Service | MOD-8 | Verifies a proof and records the outcome. | FR-027, FR-044 |
| CMP-021 | Outcome and History Service | MOD-6, MOD-8 | One outcome per session, the Service Provider log, the End User history, and retrieval by the Service Provider and the extension. | FR-023, FR-024, FR-028 to FR-030, FR-042, FR-045 |
| CMP-022 | Notification Service | MOD-3 | Push delivery to the paired device, revoked-credential notices, and confirmation emails. | FR-018, FR-019, CI-001, CI-006 |
| CMP-023 | Audit and Logging Service | Cross-cutting | Structured logs and audit records without claim values. | NFR-003 |
| CMP-024 | Data Access Layer | Cross-cutting | Prisma client, transactions, and constraints. | SI-001 |
| CMP-025 | PostgreSQL Database | Cross-cutting | Persistent storage (Section 4.4). | SI-001 |
| CMP-026 | Credential Issuer Services | Actor side | Four services (national identity, education, enrollment, employment) that validate attributes, sign credentials with predicate claims, credential ID, and expiry, and send signed revocation requests. | FR-004 to FR-007, FR-017, FR-037 |
| CMP-027 | SD-JWT Library | Cross-cutting | Shared code to issue, present, and verify SD-JWTs with SHA-256 digests and RSA signatures. | FR-026, FR-044 |

***Table 4.5: Module to Component Map***

| Module | Components |
| --- | --- |
| MOD-1 User Onboarding and Profile Setup | CMP-001, CMP-006, CMP-013, CMP-014, CMP-015, CMP-016, CMP-026 |
| MOD-2 Credential Wallet | CMP-002, CMP-006, CMP-016, CMP-017, CMP-026 |
| MOD-3 Notification System | CMP-003, CMP-022 |
| MOD-4 Approval and Rejection Interface | CMP-003 |
| MOD-5 Proof Generation System | CMP-004, CMP-006, CMP-027 |
| MOD-6 Verification History and Logs | CMP-005, CMP-010, CMP-021 |
| MOD-7 Browser Extension Interface | CMP-007, CMP-008, CMP-009, CMP-014 |
| MOD-8 Web Portal | CMP-010, CMP-011, CMP-012, CMP-013, CMP-014, CMP-017, CMP-018, CMP-019, CMP-020, CMP-021 |
| Cross-cutting | CMP-012, CMP-023, CMP-024, CMP-025, CMP-027 |

### 4.2.3 Deployment View

Fig. 4.3 shows how the components are deployed. The backend server, the web portal, the four issuer services, and the database run as containers on one Docker host behind an Nginx reverse proxy. The reverse proxy terminates TLS 1.3 (CON-012) and forwards traffic to the containers over the internal Docker network. The phone, the Chrome browser, and the Service Provider server reach the system only through the reverse proxy. The hosting environment is specified in Section 5.5.

Fig. 4.3: Deployment View of NexusID

The phone holds the encrypted SQLite database and the Android Keystore. The backend server sends push notifications through an external push service and confirmation emails through an external mail server. Issuer services reach the backend server over the internal network to send revocation requests.

### 4.2.4 Architecture Decision Records

Table 4.6 records the main architectural decisions, the alternative that was rejected, and the consequence of each decision.

***Table 4.6: Architecture Decision Records***

| ID | Decision and Rationale | Alternative Rejected | Consequence |
| --- | --- | --- | --- |
| ADR-001 | Layered client-server architecture with one backend server. The clients share the rules for sessions, registries, and verification, and one server keeps them in one place. | Separate microservices for every function. The cross-service deployment and debugging would cost too much. | One deployable backend. Layers keep it modular, so a service can be split out later. |
| ADR-002 | Credential Issuers run as separate small services outside the backend, one per attribute category. In the real world issuers are separate organizations that own their signing keys and fail independently. | Issuance inside the backend server. The backend would hold issuer keys and see attribute values. | A simulated issuer is replaced by a real one with a registry entry (NFR-021). One failing issuer does not stop the others. |
| ADR-003 | Issuers sign predicate claims from a fixed catalog (BR-021). SD-JWT reveals or hides claims but does not compute a condition such as age over 18, so the result of each condition is signed at issuance. | Sign raw values and compute the condition at proof time. The proof would disclose the value, which NFR-010 forbids. | A new condition needs a new catalog entry and re-issuance. Credentials carry one claim per condition. |
| ADR-004 | The mobile application sends attributes directly to the issuer. The backend publishes the issuer registry and stores credential metadata only. | Route attributes through the backend. The backend would see attribute values (BR-015, NFR-010). | The application looks up the registry before issuance. The metadata lets the backend confirm which issuer signed a credential (FR-017). |
| ADR-005 | The backend creates the session and nonce, verifies the proof, and records one outcome. The Service Provider backend reads the outcome with its API key. | The Service Provider verifies the proof itself. Each provider would need the registries and the revocation data, and replay protection would depend on each provider. | Service Providers rely on the NexusID outcome (ASM-005). Verification logic exists once. |
| ADR-006 | The revocation registry is owned by the backend and has three sources: attribute update, device key replaced by account recovery, and issuer-signed revocation request. The issuer decides when to revoke. NexusID enforces the decision. | A revocation list published by issuers and checked by each Service Provider. It needs integration at every provider and does not cover device keys. | The registry is checked at every verification (NFR-013). Entries are permanent and survive credential deletion (BR-012, BR-019). |
| ADR-007 | The phone receives requests by push notification. The extension relays the request and retrieves the result by polling, and it never handles proofs. | A WebSocket connection from the extension. A Manifest V3 service worker does not run continuously, so a long-lived connection needs extra handling. | The result can appear up to one polling interval late. The proof travels from phone to backend only. |
| ADR-008 | The device private key and the credential encryption key stay in Android Keystore. In-app authentication is required to display credentials and to approve a request. | Software keys in application storage. They can be extracted from a compromised device. | Android only (OE-001). Keys cannot be recovered, so a lost device is handled by account recovery (FR-037). |
| ADR-009 | Authentication depends on the actor. The End User signs a challenge with the device key on the phone and for portal sign-in. The Service Provider uses email and password on the portal. Service Provider backends use an API key. Account recovery uses email, password, and issuer re-verification. | One email and password login for all actors. Portal sign-in would not be tied to the device key (BR-016), and recovery cannot depend on the lost device. | The API layer supports three authentication paths. Passwords and API keys are stored as hashes (NFR-018). |
| ADR-010 | PostgreSQL 16 with Prisma on the server and encrypted SQLite on the phone. Sessions, outcomes, history, and audit records are relational. Unique constraints make nonce reuse detectable, and JSONB holds flexible metadata. | The document database named in the project proposal. Relational integrity and unique constraints are needed. | One schema (Section 4.4) with migrations managed by Prisma. |
| ADR-011 | Docker Compose with an Nginx reverse proxy that terminates TLS. | Starting each service by hand. Environments would differ between the three members. | One command starts the system. TLS configuration is in one place (CON-012). |
| ADR-012 | The End User history is stored apart from the Service Provider outcome log. | One shared record with a visibility flag. Deleting End User history must not touch the provider log (BR-023), and the provider log must not identify the End User. | Two records per session, written in one transaction. |

## 4.3 Design Models

NexusID uses an object-oriented design, so this section presents the component, class, sequence, activity, and state models. The use case diagram is in Chapter 3. The architecture, layered, and deployment views are in Section 4.2, and the ER diagram is in Section 4.4. Data flow diagrams and structure charts are not used, because the design is not procedural. The event-driven behavior of the verification cycle is specified in the event-response table of Chapter 3 (Table 3.2).

***Table 4.7: Design Models of NexusID***

| Model | Figure | Purpose | Related Use Cases or Requirements |
| --- | --- | --- | --- |
| Use case diagram | Fig. 3.1 | Actors and their interactions with the system. | UC-001 to UC-014 |
| Architecture (box-and-line) view | Fig. 4.1 | System boundary and the main parts. | Section 4.2 |
| Layered view | Fig. 4.2 | Layers of the architecture. | Section 4.2.1 |
| Deployment diagram | Fig. 4.3 | Where each part runs. | Section 4.2.3 |
| Component diagram | Fig. 4.4 | Components and the interfaces between them. | Section 4.2.2 |
| Class diagram | Fig. 4.5 | Domain classes, their state rules, and the services that apply them. | All modules |
| Sequence diagram: issuance | Fig. 4.6 | Time-ordered interaction for issuing and storing a credential. | UC-003, UC-011; FR-006, FR-007 |
| Sequence diagram: verification cycle | Fig. 4.7 | Time-ordered interaction from session creation to the outcome. | UC-004, UC-014; FR-019 to FR-027, FR-032, FR-043 to FR-045 |
| Sequence diagram: issuer revocation | Fig. 4.8 | Issuer-signed revocation and its effect on the wallet. | UC-012; FR-017, FR-018 |
| Sequence diagram: account recovery | Fig. 4.9 | Recovery after device loss. | UC-007; FR-037 |
| Activity diagram with swimlanes | Fig. 4.10 | Responsibilities and decisions in the verification process. | UC-004, UC-014 |
| State diagram: credential lifecycle | Fig. 4.11 | States of a credential. | FR-010, FR-013, FR-016, FR-017 |
| State diagram: verification session | Fig. 4.12 | States of a verification session. | FR-024, FR-043 to FR-045 |
| ER diagram | Fig. 4.13 | Data model of the backend. | Section 4.4 |

### 4.3.1 Component Diagram

Fig. 4.4 shows the components of Table 4.4 and the interfaces between them. Each component belongs to one deployable part: the mobile application, the extension, the portal, the backend server, or the issuer services. Every call from a client to the backend server goes through the API layer (CMP-012), which provides the interfaces of Table 4.8.

Fig. 4.4: Component Diagram of NexusID

The mobile application reaches the Credential Issuer services directly through IF-001, and reaches the backend server through IF-002, IF-003, IF-006, and IF-007. The End User Portal reaches the Credential Issuer services through IF-001 during account recovery. The extension reaches the backend server through IF-003 and IF-005 and has no interface to the issuers. A Service Provider backend reaches the backend server only through IF-004. The Credential Issuer services reach the backend server only through IF-008. The SD-JWT library is a dependency of the mobile application, the backend services, and the issuer services.

***Table 4.8: Interfaces between Components***

| Interface | Provided by | Required by | Purpose | Related Requirements |
| --- | --- | --- | --- | --- |
| IF-001 Issuance API | CMP-026 | CMP-001, CMP-002, CMP-010 | Attribute submission, re-issuance, and re-verification at the issuer. | FR-006, FR-007, FR-014, FR-037 |
| IF-002 Registry and Metadata API | CMP-012 | CMP-001, CMP-002 | Issuer registry lookup, credential metadata registration, and revocation status of the wallet’s credentials. | FR-004, FR-007, FR-018 |
| IF-003 Account, Device and Pairing API | CMP-012 | CMP-001, CMP-009, CMP-010 | Registration, device key registration, QR challenges, pairing, portal sign-in, and recovery. | FR-001, FR-002, FR-003, FR-031, FR-036, FR-037 |
| IF-004 Session and Outcome API | CMP-012 | Service Provider backend | Create a session and read the outcome with an API key. | FR-043, FR-045 |
| IF-005 Relay and Poll API | CMP-012 | CMP-008 | Relay a detected request and poll for the outcome. | FR-032, FR-034 |
| IF-006 Response and Proof API | CMP-012 | CMP-003, CMP-004 | Report a decline or a failure and submit the proof. | FR-023, FR-025, FR-027 |
| IF-007 History API | CMP-012 | CMP-005, CMP-010 | Read and delete the End User history. | FR-028, FR-029, FR-030 |
| IF-008 Revocation Request API | CMP-012 | CMP-026 | Signed revocation requests from issuers. | FR-017 |
| IF-009 Service Provider Portal API | CMP-012 | CMP-011 | Registration, requirements, API keys, and the verification log. | FR-039 to FR-042 |
| IF-010 Push Delivery | Push service (external) | CMP-022 | Notifications to the paired device. | FR-018, FR-019 |

### 4.3.2 Class Diagrams

Fig. 4.5 shows the main classes of the backend server. 

Fig. 4.5: Class Diagram of the Backend - NexusID

Fig. 4.5.1 shows the main classes of the mobile application. 

Fig. 4.5.1 : Class Diagram of the Mobile Application - NexusID

Fig. 4.5.2 shows the services and their relationships with the backend

Fig. 4.5.2 : Class Diagram of the Services - NexusID

The diagrams show these design points:

- **A Credential** on the phone holds the signed SD-JWT, encrypted, and works out its own status from its expiry and revocation date. The backend holds only a **CredentialRecord**, which has no attribute values.

- **A RevocationEntry** targets exactly one credential record or exactly one device. Its source is an attribute update, an account recovery, or an issuer request.

- A **Device** is owned by one End User. An End User has more than one device record after recovery, because the replaced device stays as a revoked record.

- An **Outcome** carries a result and a proof hash and no claim values. **A HistoryEntry** is separate from the Outcome, so that deleting End User history does not change the Service Provider log (ADR-012, BR-023).

- **A VerificationSession** is created for one Service Provider and one predicate claim. It is routed to a device only when a valid request is relayed.

- **SessionService**, **VerificationService**, and **RevocationService** hold the checks of FR-043, FR-044, and FR-017. The route handlers only call them.

### 4.3.3 Sequence Diagrams

The four diagrams below show the interactions that carry the main requirements. Numbers in the diagrams give the order of the messages.

#### 4.3.3.1. Issuance

Fig. 4.6 shows how a credential is issued and stored (UC-003).

Fig. 4.6: Sequence Diagram for Credential Issuance

The mobile application takes the issuer entry from the registry and sends the attribute values directly to the issuer, so the backend server never receives them (BR-010). The application checks the issuer signature against the registry key before it stores the credential. It registers only the metadata with the backend server. If the registration fails, the stored credential is discarded and issuance is reported as failed.

#### 4.3.3.2. Verification Cycle

Fig. 4.7 shows a verification from the creation of the session to the grant or denial of access (UC-004, UC-014).

Fig. 4.7: Sequence Diagram for the Verification Cycle

The backend server creates the session and the nonce, and the Service Provider backend reads the outcome with its API key. The extension relays the request and polls for the result. The proof travels only from the phone to the backend server, so the extension and the website never receive it. The response window of 120 seconds starts when the session is created. Every recorded outcome of a session that reached the End User’s device also creates the End User history entry. The last three messages take place after the outcome is recorded.

#### 4.3.3.3. Issuer Revocation

Fig. 4.8 shows an issuer-signed revocation request and its effect on the wallet (UC-012).

Fig. 4.8: Sequence Diagram for Issuer Revocation

The backend server accepts the request only when the signature verifies against the registry key and the named credential was signed by the same issuer (BR-019). A rejected request is logged and audited. An accepted request adds the credential ID to the revocation registry, and from then on every proof from that credential is rejected at verification.

#### 4.3.3.4. Account Recovery

Fig. 4.9 shows recovery after the loss of the device (UC-007).

Fig. 4.9: Sequence Diagram for Account Recovery

Recovery needs the registration email and password and a signed confirmation from each issuer (BR-024). The portal sends the re-verification data directly to the issuer, so the backend server does not receive it. The backend server verifies each confirmation against the registry key, adds the previous device key to the revocation registry, and then issues a single-use QR code. Scanning it on the new device registers the new device key, and the issuers issue new credentials bound to that key.

### 4.3.4 Activity Diagram

Fig. 4.10 shows who does what in a verification and which decisions lead to each outcome.

Fig. 4.10: Activity Diagram of the Verification Process

The four swim lanes are the Service Provider, the extension, the backend server, and the mobile application. Every path ends in one recorded outcome. A failed authentication returns the End User to the request screen, where the request can be retried, declined, or left to expire. The checks of the proof follow the order in FR-044. After the outcome is recorded, the extension and the Service Provider read it in parallel.

### 4.3.5 State Diagrams

#### 4.3.5.1. Credential Lifecycle

Fig. 4.11: State Diagram of a Credential

A credential is Valid until its expiry passes, until an attribute update invalidates it, or until its issuer revokes it. Revoked is permanent. An attribute update starts a new request for a new credential at the issuer (FR-014). Deleting a credential removes it from the device but does not remove its revocation entry (BR-012).

#### 4.3.5.2. Verification Session

Fig. 4.12: State Diagram of a Verification Session

A session ends in exactly one of four final states. A relayed request that fails its checks does not change the state of the session. The session stays Created until it expires.

## 4.4 Data Design

The backend stores its data in PostgreSQL 16 through Prisma (ADR-010). The mobile application stores credentials and profile data in an encrypted SQLite database on the phone. The design separates the two. The backend holds account, routing, registry, session, and outcome data. It holds no attribute values and no claim values (BR-015, NFR-010). All personal attribute data stays on the phone or with the Credential Issuer.

### 4.4.1 Data Storage Overview

***Table 4.9: Where Data Is Stored***

| Data | Location | Protection | Related Requirements |
| --- | --- | --- | --- |
| Accounts, devices, pairings, credential metadata, revocation entries, Service Provider accounts, hashed API keys, sessions, outcomes, history, and audit records | Backend PostgreSQL database | TLS in transit, hashed secrets, and no claim values | FR-001, FR-017, FR-028, FR-043 to FR-045 |
| Signed credentials | Encrypted SQLite on the phone | Encrypted at rest with a key held in Android Keystore | FR-012, NFR-016 |
| Profile attributes and uploaded national identity information | Encrypted SQLite on the phone | Same as above. Sent only to the Credential Issuer. | FR-008, FR-009, BR-011 |
| Device private key | Android Keystore | Never exported | BR-017, NFR-014 |
| Pairing secret of the browser | Extension storage in the browser | Only its SHA-256 hash is stored in the backend | FR-003, FR-031 |
| Attribute data validated by issuers and issuer signing keys | Credential Issuer services | Outside the NexusID backend. Only the public key is in the registry. | FR-004, FR-006 |
| Application logs | Container output of the Docker host | Contain no claim values | NFR-003, NFR-010 |

### 4.4.2 Data Dictionary

Entities are listed alphabetically. Types are PostgreSQL types. PK is a primary key, FK a foreign key, UQ a unique value, and NN a value that is required. A column without NN may be empty. Identifiers are UUIDs generated by the database, and times are stored with their time zone.

***Table 4.10: Enumerated Types***

| Type | Values | Used By |
| --- | --- | --- |
| attribute_category | NATIONAL_IDENTITY, EDUCATION, ENROLLMENT, EMPLOYMENT | issuers, credential_records, predicate_claims |
| challenge_purpose | PAIRING, PORTAL_SIGNIN, RECOVERY | qr_challenges |
| session_status | CREATED, PENDING, VERIFYING, CLOSED | verification_sessions |
| outcome_result | VERIFIED, FAILED, DECLINED, EXPIRED | outcomes |
| failure_reason | NO_VALID_CREDENTIAL, INVALID_SIGNATURE, REPLAY, PROOF_TOO_OLD, CREDENTIAL_EXPIRED, REVOKED | outcomes |
| revocation_source | ATTRIBUTE_UPDATE, ACCOUNT_RECOVERY, ISSUER_REQUEST | revocation_entries |

The four final states of a verification session in Fig. 4.12 are stored as the result of its outcome. The status column of the session holds only the states before a result exists, and CLOSED when the outcome is recorded.

**Entity: api_keys.** One row for each API key of a Service Provider. Keys are stored only as hashes (NFR-018).

***Table 4.11: Data Dictionary of api_keys***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Key identifier. |
| service_provider_id | uuid | FK, NN | Service Provider that owns the key. |
| prefix | text | UQ, NN | First characters of the key. Shown in the portal and used to find the row. |
| key_hash | char(64) | NN | SHA-256 hash of the key, which is a random 256-bit value. |
| created_at | timestamptz | NN | Creation time. |
| revoked_at | timestamptz |  | Set when the key is rotated. Empty while the key is active. |

**Entity: audit_logs.** Append-only audit records (Section 4.6.5). Contain no name, email address, or claim value.

***Table 4.12: Data Dictionary of audit_logs***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | bigint | PK, identity | Record number. |
| event_type | text | NN | Event, for example SESSION_CREATED, OUTCOME_RECORDED, REVOCATION_ADDED, REVOCATION_REJECTED, RELAY_REJECTED, API_KEY_ROTATED, RECOVERY_COMPLETED. |
| subject_type | text |  | Type of the affected record, for example DEVICE. |
| subject_id | uuid |  | Identifier of the affected record. It has no foreign key, so the audit record outlives the record. |
| session_id | uuid |  | Verification session, when the event concerns one. It has no foreign key. |
| metadata | jsonb |  | Non-sensitive detail such as the rejection reason. |
| created_at | timestamptz | NN | Time of the event. |

**Entity: credential_records.** Metadata of each credential held on a device. It holds no attribute values.

***Table 4.13: Data Dictionary of credential_records***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| credential_id | uuid | PK | Credential ID carried in the signed credential. |
| device_id | uuid | FK, NN | Device that holds the credential. |
| issuer_id | uuid | FK, NN | Issuer that signed the credential. |
| category | attribute_category | NN | Category of the credential. Must match the category of the issuer (CST-002). |
| expires_at | timestamptz | NN | Expiry date from the signed credential. |
| registered_at | timestamptz | NN | Time of registration with the backend. |

**Entity: devices.** A phone with its device key. A device is revoked when a row in revocation_entries refers to it. There is no separate status column, so the two cannot disagree.

***Table 4.14: Data Dictionary of devices***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Device identifier. |
| end_user_id | uuid | FK, NN | Owner of the device. |
| public_key | text | NN | RSA public key (PEM). The private key is in Android Keystore. |
| push_token | text |  | Token used to deliver notifications. Replaced when the application refreshes it. |
| device_info | jsonb |  | Device model and Android version, shown in the portal dashboard. |
| created_at | timestamptz | NN | Registration time. |

**Entity: end_users.** An End User account.

***Table 4.15: Data Dictionary of end_users***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | Uuid | PK | Account identifier. |
| name | text | NN | Name given at registration. |
| email | text | UQ, NN | Email address in lowercase (BR-001). |
| password_hash | text | NN | Salted password hash. |
| created_at | timestamptz | NN | Registration time. |

**Entity: history_entries.** The End User’s own record of a verification request. It exists only for sessions that reached the End User’s device. Deleting it does not change the outcome or the Service Provider log (BR-023).

***Table 4.16: Data Dictionary of history_entries***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Entry identifier. |
| end_user_id | uuid | FK, NN | Owner of the entry. |
| outcome_id | uuid | FK, UQ, NN | Outcome that the entry lists. The date, condition, and result are read from it. |
| platform_name | text | NN | Platform name as shown to the End User when the request was answered. |

**Entity: issuers.** The issuer public key registry. The prototype registers one issuer for each category, and the schema does not limit the number.

***Table 4.17: Data Dictionary of issuers***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK, UQ with category | Issuer identifier. |
| issuer_code | text | UQ, NN | Identifier carried in the issuer claim of credentials. |
| name | text | NN | Name shown to End Users. |
| category | attribute_category | NN | Attribute category that the issuer signs. |
| endpoint_url | text | NN | Base address of the issuance, re-issuance, and re-verification interface. |
| public_key | text | NN | RSA public key (PEM) used to verify credentials, revocation requests, and confirmations. |
| active | boolean | NN, default true | If false, the issuer is not offered for issuance and its credentials are not accepted. |
| added_at | timestamptz | NN | Time of registration. |

**Entity: outcomes.** The one recorded result of a verification session. It holds no claim values (NFR-010).

***Table 4.18: Data Dictionary of outcomes***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Outcome identifier. |
| session_id | uuid | FK, UQ, NN | Session that the outcome closes. One outcome for each session. |
| result | outcome_result | NN | Verified, failed, declined, or expired. |
| failure_reason | failure_reason |  | Set only when the result is FAILED. |
| proof_hash | char(64) |  | SHA-256 hash of the submitted proof. Empty when no proof was submitted. |
| issuer_id | uuid | FK | Issuer of the credential used, when it is known. |
| recorded_at | timestamptz | NN | Time the outcome was recorded. |

The condition name is read from the predicate_code of the session.

**Entity: pairings.** A link between one browser and one device.

***Table 4.19: Data Dictionary of pairings***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Pairing identifier. |
| device_id | uuid | FK, NN | Paired device. |
| browser_label | text | NN | Label given by the extension, for example “Chrome on Windows”. |
| token_hash | char(64) | UQ, NN | SHA-256 hash of the pairing secret held by the extension. |
| created_at | timestamptz | NN | Pairing time. |
| revoked_at | timestamptz |  | Set when the pairing is revoked. Empty while it is active. |

**Entity: predicate_claims.** The fixed catalog of predicate claims (FR-005, BR-021).

***Table 4.20: Data Dictionary of predicate_claims***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| code | text | PK | Code of the condition, for example AGE_OVER_18. |
| Category | attribute_category | NN | Category whose issuer signs the condition. |
| Label | text | NN | Wording shown to End Users and Service Providers, for example “Age over 18”. |

The table holds nine entries: 

- AGE_OVER_18 

- AGE_OVER_21 

- NATIONALITY_PAKISTANI

- DEGREE_BACHELOR_OR_HIGHER

- ENROLLED_CURRENT

- CGPA_AT_LEAST_2_0 

- CGPA_AT_LEAST_3_0 

- CGPA_AT_LEAST_3_5 

- EMPLOYMENT_ACTIVE

 It changes only through a database migration.

**Entity: qr_challenges.** Single-use codes for pairing, portal sign-in, and the registration of a new device during recovery (BR-002).

***Table 4.21: Data Dictionary of qr_challenges***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Challenge identifier. |
| purpose | challenge_purpose | NN | Pairing, portal sign-in, or recovery. |
| challenge | text | UQ, NN | Random value in the QR code. |
| poll_secret_hash | char(64) |  | Hash of the secret held by the waiting browser or portal page. For pairing it becomes the token_hash of the pairing. |
| browser_label | text |  | Browser label. Pairing only. |
| end_user_id | uuid | FK | Account being recovered. Recovery only. |
| device_id | uuid | FK | Device that scanned the code. |
| created_at | timestamptz | NN | Creation time. |
| expires_at | timestamptz | NN | End of the QR validity window (120 seconds by default). |
| used_at | timestamptz |  | Time of use. A used code cannot be used again. |

**Entity: revocation_entries.** The revocation registry. Each row revokes one credential or one device key, and rows are permanent (BR-012, BR-019).

***Table 4.22: Data Dictionary of revocation_entries***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Entry identifier. |
| credential_id | uuid | FK, UQ | Revoked credential. |
| device_id | uuid | FK, UQ | Device whose key is revoked. |
| source | revocation_source | NN | Attribute update, account recovery, or issuer request. |
| issuer_id | uuid | FK | Issuer that sent the request. Issuer requests only. |
| revoked_at | timestamptz | NN | Time the entry was added. |

**Entity: service_provider_requirements.** The predicate claims that a Service Provider has chosen to require (FR-041).

***Table 4.23: Data Dictionary of service_provider_requirements***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| service_provider_id | uuid | PK, FK | Service Provider. |
| predicate_code | text | PK, FK | Predicate claim from the catalog. |

**Entity: service_providers.** A Service Provider account.

***Table 4.24: Data Dictionary of service_providers***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Account identifier. |
| name | text | NN | Platform name shown to End Users on the request screen. |
| email | text | UQ, NN | Email address in lowercase (BR-008). |
| password_hash | text | NN | Salted password hash. |
| created_at | timestamptz | NN | Registration time. |

**Entity: verification_sessions.** One verification attempt.

***Table 4.25: Data Dictionary of verification_sessions***

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| id | uuid | PK | Session ID. |
| service_provider_id | uuid | FK, NN | Service Provider that created the session. |
| predicate_code | text | FK, NN | Requested predicate claim. |
| nonce | text | UQ, NN | Single-use nonce, unique across all sessions. |
| nonce_used_at | timestamptz |  | Set when a proof is taken for verification. If it is already set, the proof is a replay. |
| status | session_status | NN, default CREATED | Created, pending, verifying, or closed. |
| device_id | uuid | FK | Device that received the request. Set when a valid request is relayed. |
| created_at | timestamptz | NN | Creation time. |
| expires_at | timestamptz | NN | End of the response window (120 seconds from creation by default). |

**Local database on the phone.** The encrypted SQLite database has two tables. The status of a credential is computed from the columns and is not stored.

***Table 4.26: Data Dictionary of the Mobile Local Database***

| Table | Column | Type | Description |
| --- | --- | --- | --- |
| credentials | credential_id | text, PK | Credential ID. |
| credentials | category | text | Attribute category. |
| credentials | issuer_code | text | Issuer of the credential. |
| credentials | conditions | text | Codes of the predicate claims in the credential. |
| credentials | issued_at, expires_at | text (ISO time) | Issue and expiry times. Expired is computed from expires_at. |
| credentials | revoked_at | text (ISO time) | Set after an attribute update or when the backend reports a revocation. Revoked is computed from it. |
| credentials | encrypted_sd_jwt | blob | The signed SD-JWT, encrypted with the Keystore-protected key. |
| credentials | issuer_public_key | text | RSA public key (PEM) of the issuer, copied from the issuer public key registry at issuance and used to check the issuer signature before use (FR-012) |
| profile_attributes | id | integer, PK | Row identifier. |
| profile_attributes | category, field_name | text | Attribute category and field. |
| profile_attributes | encrypted_value | blob | Attribute value, encrypted with the Keystore-protected key. |
| profile_attributes | updated_at | text (ISO time) | Time of the last change. |

### 4.4.3 ER Diagram

Fig. 4.13 shows the backend tables and their relationships in crow’s foot notation.

Fig. 4.13: ER Diagram of the Backend Database

The diagram shows these design points:

- An End User owns one or more devices. A device holds the credential records, and a device that is replaced stays as a record.

- A revocation entry points to one credential record or to one device, never to both and never to neither (CST-003).

- A session has at most one outcome, and an outcome has at most one history entry (ADR-012). The session is linked to a device only when the request reaches an End User.

- A Service Provider has many sessions and many API keys, but only one active key (IDX-014).

- Audit records have no foreign keys, so they survive any change to the records they describe.

### 4.4.4 Normalization

The tables are in third normal form, except for the three deliberate exceptions listed in Table 4.27. Columns hold single values. No column holds a list. Each session carries one predicate claim, and the conditions that a Service Provider requires are stored in a join table. Every non-key column depends on the whole key and on nothing else.

***Table 4.27: Normalization Decisions***

| Decision | Effect |
| --- | --- |
| The public key and push token are stored on the device and not on the End User. | An End User has more than one device after account recovery, and these values belong to the device. |
| The revoked state of a device or a credential exists only as a row in revocation_entries. | There is one source of truth, so a status column cannot disagree with the registry. |
| The result of a session exists only in outcomes. | The session status does not repeat the final result. |
| The nonce and its use are columns of the session. | A separate table of used nonces is not needed, and the nonce is one atomic update (TXN-002). |
| API keys are in their own table with a revocation time. | A Service Provider has several keys over time and only one active key. |
| The predicate claim catalog is a table that other tables refer to. | Sessions and requirements can only name existing conditions (BR-021). |
| **Deliberate exception:** credential_records.category repeats the category of the issuer. | Kept so that metadata can be filtered without a join. A composite foreign key keeps the two equal (CST-002). |
| **Deliberate exception:** history_entries.platform_name repeats the name of the Service Provider. | A later change of the name must not rewrite what the End User answered. It is the only copied value in the table. |
| **Deliberate exception:** device_info and audit_logs.metadata are JSONB. | They are descriptive, and no constraint, join, or filter depends on their content. |

### 4.4.5 Indexes

Indexes support the queries of the verification cycle and the unique rules of Chapter 3.

***Table 4.28: Indexes***

| ID | Table and Columns | Type | Purpose |
| --- | --- | --- | --- |
| IDX-001 | end_users (email) | Unique | Login and unique email (BR-001). |
| IDX-002 | devices (end_user_id) | Index | Find the devices of an End User. |
| IDX-003 | pairings (token_hash) | Unique | Authenticate a request from the extension. |
| IDX-004 | pairings (device_id) | Index | Find the paired device and list pairings in the dashboard. |
| IDX-005 | qr_challenges (challenge) | Unique | Find the challenge when a code is scanned. |
| IDX-006 | qr_challenges (expires_at) | Index | Delete expired challenges. |
| IDX-007 | issuers (issuer_code) | Unique | Find the issuer from the issuer claim. |
| IDX-008 | issuers (category) where active | Partial | Registry lookup by category. |
| IDX-009 | credential_records (device_id) | Index | Credentials of a device. |
| IDX-010 | revocation_entries (credential_id) | Unique, not null | Revocation check and one entry for each credential. |
| IDX-011 | revocation_entries (device_id) | Unique, not null | Revocation check and one entry for each device. |
| IDX-012 | service_providers (email) | Unique | Login and unique email (BR-008). |
| IDX-013 | api_keys (prefix) | Unique | Find the key row for an API key. |
| IDX-014 | api_keys (service_provider_id) where revoked_at is empty | Partial, unique | One active key for each Service Provider (BR-009). |
| IDX-015 | verification_sessions (nonce) | Unique | Unique nonces across all sessions (FR-043). |
| IDX-016 | verification_sessions (service_provider_id, created_at descending) | Index | Verification log of a Service Provider. |
| IDX-017 | verification_sessions (status, expires_at) | Index | Find sessions whose response window has ended. |
| IDX-018 | outcomes (session_id) | Unique | One outcome for each session (FR-045). |
| IDX-019 | history_entries (end_user_id) | Index | History of an End User. |
| IDX-020 | history_entries (outcome_id) | Unique | One history entry for each outcome. |
| IDX-021 | audit_logs (event_type, created_at descending) | Index | Search audit records by event. |
| IDX-022 | audit_logs (session_id) | Index | Audit records of a session. |
| IDX-023 | audit_logs (created_at) | Index | Retention purge. |

### 4.4.6 Constraints and Integrity

***Table 4.29: Constraints***

| **ID** | **Table** | **Rule** | **Reason** |
| --- | --- | --- | --- |
| CST-001 | All tables | Every foreign key restricts deletion. The application does not delete a referenced row. | Credentials, devices, revocation entries, and outcomes are permanent (BR-012, BR-019). |
| CST-002 | credential_records | The pair (issuer_id, category) refers to the pair (id, category) of issuers, which is unique. | The category cannot differ from the category of the issuer. |
| CST-003 | revocation_entries | Exactly one of credential_id and device_id is set. | An entry revokes one thing. |
| CST-004 | revocation_entries | ATTRIBUTE_UPDATE requires credential_id and no issuer_id. ISSUER_REQUEST requires credential_id and issuer_id. ACCOUNT_RECOVERY requires device_id and no issuer_id. | The source matches the target (FR-013, FR-017, FR-037). |
| CST-005 | verification_sessions | expires_at is later than created_at. device_id is set when the status is PENDING or VERIFYING. nonce_used_at is empty when the status is CREATED or PENDING. | A session is routed before it is answered, and a nonce is used only when a proof arrives. |
| CST-006 | outcomes | failure_reason is set if and only if the result is FAILED. proof_hash is empty when the result is DECLINED or EXPIRED. | Each result carries the fields that belong to it. |
| CST-007 | qr_challenges | PAIRING requires browser_label and poll_secret_hash and no end_user_id. PORTAL_SIGNIN requires poll_secret_hash and no end_user_id. RECOVERY requires end_user_id. expires_at is later than created_at. | Each purpose carries the fields that belong to it. |
| CST-008 | end_users, service_providers | The email address equals its lowercase form. | Unique email regardless of case. |
| CST-009 | revocation_entries, outcomes, audit_logs | The application database role can only insert and read these tables. A separate maintenance role removes audit records at the end of their retention. | Revocation and outcomes cannot be changed or removed (BR-019, FR-045). |
| CST-010 | All tables | Columns not marked as empty in the dictionary are NOT NULL, and enumerated columns accept only the values of Table 4.10. | Basic validity of every row. |

Prisma does not describe check constraints, partial unique indexes, and role privileges, so they are added in the SQL of the migrations. The API layer also validates every request before it reaches the database (SEC-014).

***Table 4.30: Transactional Rules***

| **ID** | **Rule** |
| --- | --- |
| TXN-001 | Recording an outcome, creating the history entry for a routed session, and setting the session status to CLOSED happen in one transaction (ADR-012). |
| TXN-002 | A nonce is consumed by one conditional update of nonce_used_at where it is still empty. If no row changes, the proof is rejected as a replay. |
| TXN-003 | At account recovery, the revocation entry for the previous device is added once the issuer confirmations are verified. The new device is registered in a separate transaction when the recovery QR code is scanned. If the code is not scanned, recovery can be repeated and the previous key stays revoked. |
| TXN-004 | Rotating an API key revokes the previous key and creates the new one in one transaction, so there is never a moment with two active keys or none (BR-009). |
| TXN-005 | Adding a revocation entry for a credential that already has one does nothing, so a repeated request does not fail. |

### 4.4.7 Retention

***Table 4.31: Data Retention***

| Data | Retention | Basis |
| --- | --- | --- |
| Devices, credential records, and revocation entries | Kept permanently. | BR-012, BR-019 |
| Pairings | Kept. A revoked pairing keeps its revocation time. | FR-038 |
| QR challenges | Deleted 24 hours after expiry (configurable). | BR-002 |
| Sessions and outcomes | Kept for the life of the prototype. | FR-042, FR-045 |
| History entries | Kept until the End User deletes them. | BR-023 |
| Audit records | 365 days (configurable). | Section 4.6.5 |
| Application logs | 30 days (configurable). They are not stored in the database. | Section 4.6.5 |

## 4.5 Human Interface Design

The interface has three parts: the Android application, the Chrome extension popup, and the web portal. The screens follow from the use cases and functional requirements of Chapter 3. Mockups in this section are conceptual until the implemented screens appear in Section 5.4 (UI-010).

### 4.5.1 Design Basis

The interface uses one dark visual style on the mobile application, the extension popup, and the web portal (UI-001). Credential cards look like identity documents, and the request screen looks like a form to sign. This tells the End User that the application handles identity data. Table 4.32 lists the design tokens. Status never relies on color alone (UI-003), and every color pair is checked against the contrast target of NFR-026.

***Table 4.******32******: Visual Tokens***

| **Token** | **Value** | **Use** |
| --- | --- | --- |
| Base surface | #0C0E13 | Screen and page background |
| Elevated surface | #13161E | Cards, panels, and sidebars |
| Overlay surface | #1A1E28 | Hover and selected states |
| Border | #252C3D | Card and input outlines |
| Text primary | #EEF0F6 | Headings and key values |
| Text secondary | #8B92A8 | Body text, labels, and the Revoked status |
| Accent | #3B6FE8 | Fill of primary buttons and active navigation, with white text. Not used for small text. |
| Success | #22C55E | Valid status and success messages |
| Danger | #EF4444 | Expired status and error messages |
| Warning | #F59E0B | Cautions |
| National Identity | #3B82F6 | Header strip of the credential card |
| Education | #8B5CF6 | Header strip of the credential card |
| Employment | #0EA5E9 | Header strip of the credential card |
| Enrollment | #10B981 | Header strip of the credential card |
| Typefaces | DM Sans, Inter, JetBrains Mono | Headings, body text, and identifiers or codes |

Each attribute category has its own color so that credential types can be told apart at a glance (UI-007). The Valid, Expired, and Revoked statuses each show a text label next to the color. A Revoked credential also has a struck-through title.

### 4.5.2 Screen Inventory

***Table 4.******33******: Screen Inventory***

| **Screen ID and Name** | **User or Role** | **Purpose** | **Main Objects and Actions** | **Related FR or UC** |
| --- | --- | --- | --- | --- |
| SCR-001 Registration | End User (mobile) | Create an account. | Name, email, and password fields. Create Account button. Inline field errors. Progress while the device key is generated. | FR-001, FR-002; UC-001 |
| SCR-002 Credential Wallet | End User (mobile) | List credentials after in-app authentication. | Credential cards with category, issuer, status badge, and expiry. Add Credential and Scan QR buttons. Bottom navigation to Wallet, History, and Profile. | FR-010, FR-015, FR-016, FR-018; UC-005 |
| SCR-003 Credential Detail | End User (mobile) | Show and manage one credential. | Category, issuer, status, expiry, and issued conditions. Update button. Delete button with confirmation. | FR-010, FR-011, FR-013, FR-014; UC-005 |
| SCR-004 Add Credential | End User (mobile) | Choose an attribute category. | Four category cards. | FR-006; UC-003 |
| SCR-005 Attribute Entry | End User (mobile) | Submit values to the issuer, or update a value. | Category-specific fields. National identity upload. Submit button. Progress and result message with the issuer’s reason when rejected. | FR-006, FR-007, FR-008; UC-003, UC-005 |
| SCR-006 Profile | End User (mobile) | View and edit profile information. | Name, email, and submitted attributes. Edit Attribute action. | FR-009, FR-013, FR-014; UC-005 |
| SCR-007 Scan QR Code | End User (mobile) | Pair with the extension, sign in to the portal, or complete account recovery. | Camera preview, scan frame, result message, and Retry action. | FR-003, FR-036, FR-037; UC-002, UC-007, UC-013 |
| SCR-008 Verification Request | End User (mobile) | Review and answer a request. | Platform name, requested condition, response countdown, Approve button, and Decline button. | FR-020, FR-021, FR-024; UC-004 |
| SCR-009 Proof Progress and Result | End User (mobile) | Show the progress of an approved request. | Progress steps, result message, and an error message with Retry while the response window is open. | FR-022, FR-025, FR-026, FR-027; UC-004 |
| SCR-010 Verification History | End User (mobile) | Review past requests. | Entries with platform, condition, date and time, and outcome. Delete Entry and Clear All with confirmation. | FR-028, FR-029, FR-030; UC-006 |
| SCR-011 Extension Popup | End User (extension) | Pair and follow a request. | Pairing QR code with expiry, pairing status, pending request, and result. | FR-003, FR-031, FR-033, FR-034; UC-002 |
| SCR-012 Role Selection | Visitor (portal) | Choose a role. | End User and Service Provider cards. | FR-035 |
| SCR-013 End User Sign-In | End User (portal) | Sign in by QR code. | QR code with countdown, status message, New Code button, and Recover Account link. | FR-036; UC-013 |
| SCR-014 End User Dashboard | End User (portal) | See platforms and pairings. | Connected platforms, paired browsers and devices with Revoke and confirmation, recent history, and Sign Out. | FR-038; UC-006, UC-013 |
| SCR-015 End User History | End User (portal) | Review and delete history. | Same entries and actions as SCR-010. | FR-028, FR-029, FR-030; UC-006 |
| SCR-016 Account Recovery | End User (portal) | Recover after losing the device. | Email and password form, issuer re-verification form, single-use QR code to scan on the new device, and completion message. | FR-037; UC-007 |
| SCR-017 Service Provider Registration and Login | Service Provider (portal) | Register or log in. | Platform name, email, and password fields. Submit button. Inline errors. | FR-039; UC-008 |
| SCR-018 Service Provider Dashboard | Service Provider (portal) | Monitor verifications and integrate. | Log table (time, session ID, condition, outcome), integration snippet with Copy, and links to requirements and API keys. | FR-042; UC-010 |
| SCR-019 Verification Requirements | Service Provider (portal) | Choose the required conditions. | Predicate claims from the catalog grouped by category, with checkboxes. Save button. | FR-041; UC-008 |
| SCR-020 API Keys | Service Provider (portal) | Generate and rotate keys. | Generate API Key button. Key shown once with Copy. Rotate with confirmation. | FR-040; UC-009 |

### 4.5.3 Key Screens

The screens below carry the main flows. The others follow the same tokens and layout.

Fig. 4.14: Credential Wallet (SCR-002)

**Fig. 4.14: Credential Wallet (SCR-002) -** The wallet lists one card per credential. The header strip carries the category color, the category name, and the issuer name. The status badge shows the status in color and text. The card body shows the expiry date and the conditions issued, such as Age over 18.

    Fig. 4.16: Verification Request (SCR-008)

Fig. 4.15: Attribute Entry (SCR-005)

**Fig. 4.15: Attribute Entry (SCR-005)**** - **The form fields depend on the category chosen in SCR-004. Missing or invalid values are marked inline before submission. After submission the screen shows progress, then either a success message or the issuer’s reason for rejection.

**Fig. 4.16: Verification Request (SCR-008)**** - **This is the most important screen. It shows only the requesting platform and the requested condition in plain language, with a countdown for the response window. The screen shows no stored value. Decline works with one tap. Approve opens the device authentication prompt.

Fig. 4.17: Proof Progress and Result (SCR-009)

**Fig. 4.17: Proof Progress and Result (SCR-009) -** After authentication the screen shows the steps authenticating, generating the proof, and sending. A failure shows a plain message within 5 seconds (NFR-002) and a Retry action while the response window is open.

Fig. 4.18: Extension Popup (SCR-011)

The popup has four states, described in the table below.

***Table 4.******34******: Extension Popup States***

| **State** | **Content** | **Action** |
| --- | --- | --- |
| Not paired | Pairing QR code with its remaining validity. | New Code when the code expires. |
| Paired | Pairing status and a message that no request is active. | None. |
| Request pending | Platform name, requested condition, and the message that the phone is waiting for the End User. | None. |
| Result | Verified, Failed, Declined, or Expired, with the condition and the time. | Dismiss. |

Fig. 4.19: End User Sign-In (SCR-013)

Fig. 4.19: End User Dashboard (SCR-014)

**Fig. 4.19: End User Sign-In (SCR-013)**** - **The portal shows a QR code that carries a challenge, with a countdown. The phone signs the challenge and the portal moves to the dashboard. No password field is shown.

**Fig. 4.20: End User Dashboard (SCR-014)**** - **The dashboard lists the platforms that received a verification from the End User, the paired browsers and devices with a Revoke action, and the latest history entries.

Fig. 4.21: Service Provider Dashboard (SCR-018)

**Fig. 4.21: Service Provider Dashboard (SCR-018) -** The log table shows time, session ID, requested condition, and outcome. It shows nothing that identifies the End User (FR-042). The integration snippet can be copied from the same screen.

### 4.5.4 Interaction Rules

***Table 4.******35******: Interaction Rules***

| **Rule** | **Design** |
| --- | --- |
| Loading | Nothing is shown for waits under 300 ms. A placeholder is shown up to 2 seconds. After 2 seconds the message “Taking longer than expected” appears. After 8 seconds an error with a Retry action appears. |
| Validation | Errors appear inline, next to the field, after the field loses focus or after submission (UI-005). Messages are clear and specific. |
| Confirmation | Required for deleting a credential, deleting or clearing history, revoking a pairing, and rotating an API key. Not required for Decline, which takes one tap (NFR-004). |
| Wording | Plain language, the same wording for the same event on every component, and no cryptographic terms (UI-008, NFR-005). |
| Status | Always a color and a text label (UI-003). |
| Accessibility | Contrast of at least 4.5:1 (NFR-026), labels on icon buttons, visible keyboard focus in the portal, and reduced motion when the device asks for it. |
| Layout | The portal works from 360 px to 1920 px without horizontal scrolling (UI-006, NFR-024). |
| Language | English only (UI-009). |

### 4.5.5 Navigation Flow

The mobile application opens on the wallet after in-app authentication. A notification opens the request screen directly. Fig. 4.22 shows the screen transitions.

         Fig. 4.22: Navigation Flow of the Mobile Application

The wallet is the hub. Adding, updating, and editing all pass-through SCR-005. A request opened from a notification ends at the proof screen after approval, or at the wallet after a decline or expiry.

Fig. 4.23: Navigation Flow of the Web Portal

Role selection leads to one of two separate flows. A lost device leads from the sign-in screen to account recovery and back to sign-in.

Fig. 4.24: States of the Extension Popup

A pairing that is revoked in the portal returns the popup to the not-paired state.

## 4.6 Security, Error Handling and Logging Design

This section describes how NexusID authenticates actors, protects data, handles failures, and records events. Each decision traces to the requirements that it implements.

### 4.6.1 Authentication and Authorization

***Table 4.******36******: Authentication and Authorization***

| **Actor** | **Mechanism** | **Authorization Rule** |
| --- | --- | --- |
| End User on the phone | The application signs a challenge from the backend with the device key. The backend checks the signature against the stored public key and returns a short-lived access token. | Access to the End User’s own account, devices, credential metadata, and history only. |
| End User on the portal | The portal shows a QR code with a challenge. The paired phone signs it (BR-016). | Same as above. A device that is not paired is refused. |
| End User during recovery | Registration email and password, and successful issuer re-verification (BR-024). | The recovery steps only. |
| Browser extension | A pairing token issued when the pairing completes and bound to the paired device. | Relays requests and reads the outcomes of the sessions it relayed. The token stops working when the pairing is revoked (FR-038). |
| Service Provider on the portal | Email and password, then a session. | Its own configuration, API keys, and log. |
| Service Provider backend | API key sent with each request. | Creates sessions and reads outcomes of its own sessions only (FR-045). |
| Credential Issuer | Signature on each revocation request, verified against the issuer public key registry. | Revokes only credentials that it signed. Revocation is permanent (BR-019). |

### 4.6.2 Data Protection

***Table 4.******37******: Data Protection***

| Data | Protection | Related Requirement |
| --- | --- | --- |
| Attribute values | Sent only to the issuer over TLS. Stored encrypted on the phone. Never sent to the backend. | BR-010, BR-011, BR-015 |
| Stored credentials | Encrypted at rest with a key held in Android Keystore. The issuer signature is checked before each use. | FR-012, NFR-016 |
| Device private key | Generated and used inside Android Keystore. Never exported. | BR-017, NFR-014 |
| Passwords | Stored only as salted hashes. | FR-001, FR-039, NFR-018 |
| API keys | Shown once. Stored only as a hash with a prefix for lookup. | FR-040, NFR-018 |
| Proofs | Disclose only the requested predicate claim. The backend keeps the proof hash, not the proof. | FR-026, BR-015 |
| Logs | Contain no claim values, passwords, keys, or tokens. | NFR-010 |

### 4.6.3 Security Controls

***Table 4.******38******: Security Controls***

| Design ID | Threat or Event | Control or Handling Strategy | Log or Alert | Related Requirement |
| --- | --- | --- | --- | --- |
| SEC-001 | A captured proof is sent again. | Single-use nonce, session ID binding, and a timestamp window of 60 seconds by default. | WARN with the rejection reason and session ID. | FR-026, FR-044, BR-005, NFR-011, NFR-012 |
| SEC-002 | A proof is altered in transit. | TLS 1.3 on every connection. The device signature and SHA-256 digests expose any change. | WARN on failed verification. | NFR-015, CI-002 |
| SEC-003 | A forged or unrecognized credential. | The issuer signature is checked against the registry at issuance and at every verification. | WARN with the reason. | FR-007, FR-044, BR-003 |
| SEC-004 | A stolen unlocked phone. | In-app authentication before credentials are shown and before approval. | None. The approval is not given. | FR-015, NFR-017 |
| SEC-005 | A lost phone is used later. | Account recovery adds the old device key to the revocation registry, so proofs from it are rejected. | Audit record of the revocation entry. | FR-037, BR-007, NFR-013 |
| SEC-006 | A leaked or guessed API key. | Hashed storage, key shown once, immediate invalidation on rotation, and a limit of 60 requests per minute per Service Provider. | WARN on an invalid key, logged with the key prefix only. | FR-040, BR-009, NFR-018, NFR-019 |
| SEC-007 | Flooding of unauthenticated routes. | A rate limit per source address on routes that need no login. | WARN when the limit is reached. | NFR-019 |
| SEC-008 | A relayed request that names an unknown, expired, or mismatched session. | The backend checks the session ID, nonce, and expiry and sends nothing to the End User when a check fails. | WARN with the reason. | FR-032 |
| SEC-009 | A revocation request from the wrong party. | Signature check against the registry. The named credential must have been signed by the sender. | WARN and an audit record of the rejection. | FR-017, BR-019 |
| SEC-010 | A pairing or sign-in code is reused or used late. | Codes are single-use and expire after 120 seconds by default. | INFO on creation and use, WARN on a rejected code. | BR-002, FR-036 |
| SEC-011 | A Service Provider reads another provider’s outcome. | The session owner is compared with the owner of the API key. | WARN on rejection. | FR-045 |
| SEC-012 | A stored credential is changed on the device. | The issuer signature is checked before use, and an altered credential is not used. | Error on the device. | FR-012 |
| SEC-013 | Account recovery by someone who does not own the account. | Email, password, and successful issuer re-verification are all required. | Audit record of each attempt and its result. | FR-037, BR-024 |
| SEC-014 | Malformed or hostile input. | Schema validation at every route and parameterized queries through the data access layer. | WARN with the route and field names, never the values. | FR-001, FR-006, FR-039 |

### 4.6.4 Error Handling

Services raise typed errors. The API layer turns each error into one response format with an error code and a plain message. Stack traces never reach a client. The clients map error codes to messages in plain language, with the same wording for the same event on every component (UI-008).

***Table 4.******39******: Error Handling***

| Design ID | Failure or Event | Handling Strategy | Log or Alert | Related Requirement |
| --- | --- | --- | --- | --- |
| ERR-001 | Proof generation or transmission fails on the phone. | Stops, shows an error within 5 seconds, and keeps the request open for Retry while the window lasts. | ERROR with stage and timestamp. | FR-027, NFR-002, NFR-003 |
| ERR-002 | The issuer is unreachable or rejects the values. | Shows the issuer’s reason or a retry message. No credential is stored. | ERROR on the device with stage and timestamp. | FR-006, NFR-003 |
| ERR-003 | The backend is unreachable from the phone. | Tells the End User and offers Retry. | ERROR on the device. | FR-027 |
| ERR-004 | A database error on the backend. | Retries once, then returns a server error. | ERROR. | SI-001 |
| ERR-005 | Push delivery fails. | The pending request is shown when the application is next opened. | ERROR. | FR-019, SI-006 |
| ERR-006 | The response window ends without an answer. | The request can no longer be approved and the outcome Expired is recorded. | INFO. | FR-024 |
| ERR-007 | No valid credential carries the requested claim. | Proof generation stops, the End User is told, and a failed outcome is recorded. | INFO. | FR-025 |
| ERR-008 | A proof fails a check. | The proof is rejected and a failed outcome is recorded with one reason: signature, replay, proof age, credential expiry, or revocation. | WARN. | FR-044 |
| ERR-009 | An invalid or rotated API key, or a predicate not configured for the provider. | The request is rejected with an error code. | WARN. | FR-043 |
| ERR-010 | A confirmation email cannot be sent. | The operation continues. | ERROR. | CI-001, CI-006 |
| ERR-011 | The camera, Keystore, or authentication prompt fails. | Shows a message and offers Retry. | ERROR on the device. | HI-001, HI-002, HI-005 |
| ERR-012 | The extension cannot detect or display a request. | Shows a message in the extension. | ERROR in the extension console. | SI-002 |
| ERR-013 | Invalid or incomplete input. | An inline message for each field. | None. | UI-005 |

### 4.6.5 Logging and Audit Design

NexusID keeps two kinds of records. Application logs are written by every backend component to standard output and collected by Docker. Audit records are stored in the database. Each application log record holds a UTC timestamp, a level, the component ID, the event, the request or session ID, and the stage where it applies (NFR-003).

***Table 4.******40******: Log Levels***

| Level | Use | Example |
| --- | --- | --- |
| ERROR | An operation failed because of an internal error. | A database error or a failed push delivery. |
| WARN | A request was rejected or a limit was reached. | A replayed proof or an invalid API key. |
| INFO | A normal event in the verification cycle. | A session created or an outcome recorded. |
| DEBUG | Detail for development. | Enabled in development only. |

Audit records are metadata only. They cover account creation, pairing created and revoked, session created, outcome recorded, API key generated and rotated, revocation entry added with its source, rejected revocation request, rejected relay, and recovery completed. They use internal identifiers and never hold a name, an email address, or a claim value. Deleting End User history does not delete audit records (BR-023).

Log protection follows four rules. The logger removes fields named password, key, token, and claims before writing. No API route reads or deletes audit records. Only the team can reach the Docker host. Logs and audit records are checked for claim values after 20 test verifications (NFR-010). Retention is a configurable parameter. The defaults are 30 days for application logs and 365 days for audit records. Monitoring in the prototype is manual: the team reads the container status and the logs, and reviews rejected proofs and rejected revocation requests through the audit records.

## 4.7 Risk Analysis and Sprint Plan

### 4.7.1 Risk Analysis

Probability is Low when the event is unlikely in the project period, Medium when it can reasonably happen, and High when it is already present or expected. Impact is Low when it causes minor rework, Medium when a Medium requirement or a test target is missed, and High when a High requirement.

***Table 4.******4******1: Risk Analysis***

| Risk ID | Risk | Probability | Impact | Mitigation or Contingency | Owner |
| --- | --- | --- | --- | --- | --- |
| RISK-001 | The mobile root screen is still the React Native sample, so no screen is mounted and the existing services and screens are not wired. | High | High | Sprint 1 declares and pins the mobile dependencies, mounts navigation, and wires the services to SCR-001 to SCR-005 before new features start. | Hussain |
| RISK-002 | The issuer services have no simulation mode and no provider access, so no credential can be issued. | High | High | Build a simulation mode first, with seeded attribute records, one registered signing key per category, and a registry entry for each issuer. | Hussain |
| RISK-003 | Pairing, revocation, issuer revocation requests, QR sign-in, and account recovery do not exist, and the revocation route always returns not revoked. | High | High | Pairing and the revocation registry come first, in Sprints 1 and 2. QR sign-in and account recovery follow in Sprint 3. The proof verification in FR-044 is not accepted until the registry is real. | Hussain |
| RISK-004 | Android Keystore and in-app authentication behave differently across devices and emulators. | Medium | High | Test on a physical device in Sprint 1, check the key attributes (NFR-014), and confirm the minimum Android version of 7.0 (API level 4).Demonstrate only on the tested device. | Hussain |
| RISK-005 | The proof made on the phone is not accepted by the backend because the SD-JWT presentation format differs. | Medium | High | Both sides use the shared SD-JWT library. A round-trip test with fixed test data runs in the backend suite from Sprint 2. | Safi |
| RISK-006 | API keys are stored in plain text and the backend has no rate limiting, against FR-040, NFR-018, and NFR-019. | High | Medium | Sprint 2 stores keys as hashes, regenerates existing keys, adds the rate limiter, and adds tests for both. | Safi |
| RISK-007 | The extension backend address is fixed to localhost, so the extension fails outside the development machine. | High | Medium | Read the address from build configuration and test against the Docker deployment in Sprint 1. | Khuzaifa |
| RISK-008 | The portal dashboards show fixed values and the history page falls back to sample data. | High | Medium | Sprint 3 binds both dashboards to the API, removes the fallback, and shows an empty state. | Khuzaifa |
| RISK-009 | Only the backend verification flow has automated tests, against NFR-023 and the test plan in Chapter 6. | High | Medium | Tests are part of the Definition of Done from Sprint 1. A coverage report is produced every sprint. Non-functional tests run in Sprint 4. | Team |
| RISK-010 | Push delivery depends on an external service (DEP-001) and can be late or fail. | Medium | Medium | The pending request is shown when the application opens. The extension keeps showing the pending state. Delivery time is measured in Sprint 4 (NFR-007). | Safi |
| RISK-011 | Modules depend on each other, so one late module blocks the others. | Medium | High | Agree the REST interfaces of Section 5.3 in Sprint 1, use seeded data for parallel work, and run an integration check at the end of each sprint. | Team |
| RISK-012 | Claim values reach the database or the logs by mistake (NFR-010). | Low | High | The schema has no column for claim values. The logger removes sensitive fields. The database and logs are inspected after 20 test verifications. | Safi |
| RISK-013 | The Docker deployment with Nginx and TLS 1.3 is not ready. | Medium | Medium | Set up the Compose file and the Nginx configuration in Sprint 1 and use them for every sprint review. | Khuzaifa |

### 4.7.2 Sprint Plan

Sprints last two weeks. The plan implements all 31 High requirements by the end of Sprint 3, which is 69 percent. FR-001, FR-004, FR-016, FR-019, FR-024, FR-026, FR-032, FR-033, FR-034, FR-039, FR-040, and FR-041 already exist in the repository. They are adapted or connected in the sprint that needs them and re-verified in Sprint 4. Table 4.42 lists the sprints and milestones.

***Table 4.******42******: Sprint Plan***

| Sprint or Milestone | Objectives | Requirements or Modules | Deliverables | Dependencies |
| --- | --- | --- | --- | --- |
| M-1: 22 October 2026 | Submit this document. | All chapters. | SRS and SDS document. | Supervisor review. |
| Sprint 1: 26 October to 8 November 2026 | Mount the application and wire the services. Add the issuer simulation mode. Issue and store the first credential. Pair the extension with the phone. | FR-001 (wire), FR-002, FR-003, FR-005, FR-006, FR-007, FR-010, FR-012, FR-015, FR-031. MOD-1, MOD-2, MOD-7. | Navigation with SCR-001 to SCR-005 and SCR-007. Four simulated issuers with registry entries. An encrypted credential with its metadata registered. Pairing end to end. Extension address from configuration. Docker Compose with Nginx. | Docker environment. A physical Android device (RISK-004). |
| Sprint 2: 9 to 22 November 2026 | Complete the verification cycle and the revocation registry. Harden the Service Provider interface. | FR-009, FR-011, FR-013, FR-017, FR-019, FR-020, FR-021, FR-022, FR-023, FR-025, FR-026, FR-027, FR-032, FR-040, FR-043, FR-044, FR-045. MOD-1 to MOD-5, MOD-8. FR-019, FR-026, FR-032, and FR-040 are implemented and are adapted. | A request that goes from the Service Provider session to the notification, approval, proof, backend verification, and outcome shown in the extension Profile editing and credential update and delete, so that an attribute update invalidates a credential. A revocation registry fed by attribute update and issuer requests. Hashed API keys and rate limiting. Replay, expiry, and revocation tests. | Sprint 1 credentials, pairing, and simulated issuers. |
| Sprint 3: 23 November to 6 December 2026 | Complete the portal, recovery, history, and wallet management. | FR-008, FR-014, FR-018, FR-028, FR-029, FR-030, FR-035, FR-036, FR-037, FR-038, FR-039, FR-041, FR-042. MOD-1, MOD-2, MOD-6, MOD-8. FR-039 and FR-041 are implemented and are connected. | Portal with QR sign-in, both dashboards bound to the API, account recovery with device key revocation, history on both clients, re-issuance after a credential update, and the revoked notification | Sprint 2 outcomes and revocation registry. |
| Sprint 4: 7 to 15 December 2026 | Stabilize and prepare the presentation. No new features except spillover. | Re-verification of FR-004, FR-016, FR-024, FR-033, FR-034 and of all High requirements. | Executed test plan (Chapter 6), measured non-functional targets, defect fixes, demonstration script and seed data, and the final version of Chapters 5 and 6. | Sprint 3 complete. |
| M-2: 16 to 18 December 2026 | Present the document and about 60 percent of the code. | All 31 High requirements implemented and integrated. | Presentation and demonstration. | Sprint 4 complete. |
| M-3: after the presentation | Complete the remaining backlog. | Medium and Low requirements that slipped. | Complete system. | Committee feedback. Dates are set after the presentation. |

## 4.8 Chapter Summary

This chapter presented the design of NexusID. It selected object-oriented design with Scrum, described the layered client-server architecture with its components, deployment, and decisions, and set out the design models and the data design. It then defined the 20 screens and their navigation, the security, error handling, and logging design, and the risks and the sprint plan. Chapter 5 documents the implementation of this design.

# Chapter 5: Implementation and Deployment

This chapter documents how the design of Chapter 4 is implemented and deployed. Section 5.1 gives the algorithms behind the main requirements. Section 5.2 lists the external APIs and SDKs. Section 5.3 specifies the REST API. Section 5.4 presents the implemented screens. Section 5.5 describes deployment. 

## 5.1 Algorithms

This section presents nine algorithms. Each one is traced to its requirements and design elements, and its time cost is stated. Table 5.1 lists them.

**Notation:**

- The symbol ← assigns a value and ‖ concatenates string.

- SHA-256(x) is the SHA-256 digest of x [2].

- verifyJws(token, key) verifies a compact JWS signed with RS256, which is RSASSA-PKCS1-v1_5 with SHA-256 [9].

- verifySignature(message, signature, key) verifies the same scheme over raw bytes.

- signJws(payload, k) signs inside Android Keystore with the key alias k. The key never leaves it.

- The key binding claims nonce, aud, iat, and sd_hash follow SD-JWT [1]. The sd_hash covers the presentation including its trailing “~”.

- T_proof is the proof validity window, 60 s by default (BR-022).

- FAIL(r) is a backend step. In one atomic step it records a FAILED outcome with reason r and the proof hash, creates the history entry if the session reached a device, and closes the session (TXN-001).

- FAILED is the result returned by the phone when proof generation stops after the failure has been reported to the backend.

- ERROR(c) returns an error code and records no outcome.

- An atomic step is one indivisible database operation. Either all of its changes are saved or none of them are.

- Text after // is a comment.

***Table 5.1: Algorithm Catalogue***

| ID | Algorithm | Component | Requirements | Design Reference |
| --- | --- | --- | --- | --- |
| ALG-001 | GenerateProof | CMP-004, CMP-006, CMP-027 | FR-012, FR-025, FR-026 | ADR-003, SEC-012 |
| ALG-002 | VerifyProof | CMP-020 | FR-044 | ADR-005, SEC-001, SEC-002, SEC-003 |
| ALG-003 | ConsumeNonce | CMP-019, CMP-020 | FR-043, FR-044 | TXN-002, IDX-015 |
| ALG-004 | ComputeCredentialStatus | CMP-002 | FR-010, FR-016, FR-018 | Local database (Section 4.4.2) |
| ALG-005 | ExpireSessions | CMP-019, CMP-021 | FR-024 | TXN-001, IDX-017, ERR-006 |
| ALG-006 | ValidateQrChallenge | CMP-014 | FR-003, FR-031, FR-036, FR-037 | BR-002, SEC-010, IDX-005 |
| ALG-007 | AuthenticateDeviceChallenge | CMP-013, CMP-014 | FR-002, FR-036 | ADR-009, BR-016 |
| ALG-008 | AcceptIssuerRevocation | CMP-015, CMP-017 | FR-017 | ADR-006, BR-019, SEC-009, TXN-005 |
| ALG-009 | RotateApiKey | CMP-018 | FR-040 | BR-009, TXN-004, IDX-014 |

### 5.1.1 ALG-001 GenerateProof

**Objective: **Select a valid stored credential for the requested predicate claim and produce a signed SD-JWT proof that discloses only that claim.

**Constraints: **Proof generation completes within 2 seconds for at least 95% of runs on a supported Android device (NFR-008). The private key never leaves Android Keystore (BR-017). No network call is made except the failure report.

**Assumptions: **In-app authentication has succeeded before the call (FR-015). The session ID and nonce come from the request notification. The issuer public key is stored with each credential. The wallet holds tens of credentials at most.

| **Algorithm 1: GenerateProof** |
| --- |
| **Input: **p, the requested predicate code, one of the nine catalog entries (BR-021); sid, the session ID of the verification request; n, the single-use nonce issued by the backend for the session; C, the credential records from the encrypted local database; k, the alias of the device key in Android Keystore; now, the current time. |
| **Output: **A string made of the SD-JWT presentation with one disclosure and the key binding JWT, or FAILED after the failure is reported to the backend. |
| 1: cred ← NULL  2: **for each** c in C, ordered by expiry date with the latest first, **do**  3: **if** p ∈ c.conditions and statusOf(c, now) = VALID **then***   // Algorithm 4.1*  4: jwt ← decrypt(c.encrypted_sd_jwt)*   // key held in Android Keystore*  5: **if** verifyJws(jwt.issuerJwt, c.issuer_public_key) succeeds **then**  6: cred ← c  7: exit the loop  8: **else**  9: logError("stored credential altered")  10: **end if**  11: **end if**  12: **end for**  13: **if** cred = NULL **then***   // no usable credential*  14: reportFailure(sid, NO_VALID_CREDENTIAL)  15: **return** FAILED  16: **end if**  17: d ← the disclosure in jwt whose claim name is p  18: presentation ← jwt.issuerJwt ‖ "~" ‖ d ‖ "~"  19: payload ← {nonce: n, aud: sid, iat: now, sd_hash: base64url(SHA-256(presentation))}  20: kb ← signJws(payload, k)*   // signed inside Android Keystore*  21: **return** presentation ‖ kb |

**Time complexity: **O(m + L). One pass over m credentials, one decryption and hash over a credential of length L, one RSA verification and one RSA signature, which are constant for a 2048-bit key.

**Space complexity: **O(m + L). The credential list holds m metadata records, and one decrypted credential and presentation of length L are in memory.

### 5.1.2 ALG-002 VerifyProof

**Objective: **Verify a submitted proof against every check of FR-044 and record exactly one outcome for the session.

**Constraints: **The checks run in the order device signature, issuer signature, nonce and session, proof age, credential expiry, revocation. The nonce is consumed before the proof age and credential checks, so a proof that fails those checks cannot be submitted again. The cycle from approval to recorded outcome completes within 10 seconds for at least 95% of cycles (NFR-009). The backend supports 50 concurrent sessions (NFR-025). No claim value is stored (BR-015).

**Assumptions: **The caller is authenticated as a device. The issuer registry and revocation registry are current. The server clock is authoritative. The proof was produced by Algorithm 1.

| **Algorithm 2****:**** VerifyProof** |
| --- |
| **Input: **sid, the session ID; dev, the ID of the authenticated calling device; P, the proof string from the phone; now, the server time. |
| **Output: **The outcome VERIFIED, the outcome EXPIRED, or the outcome FAILED with one reason (INVALID_SIGNATURE, NO_VALID_CREDENTIAL, REPLAY, PROOF_TOO_OLD, CREDENTIAL_EXPIRED, REVOKED), or ERROR with no outcome recorded. |
| 1: s ← the session with ID sid  2: **if** s = NULL or s.device_id ≠ dev **then**  3: **return** ERROR(SESSION_NOT_FOUND)  4: **end if**  5: **if** s.status ≠ PENDING **then**  6: logWarn("repeated submission")*   // a session has one outcome only*  7: **return** ERROR(SESSION_NOT_OPEN)  8: **end if**  9: **if** now ≥ s.expires_at **then**  10: expireSessions(now, sid)*   // Algorithm 5 records the EXPIRED outcome*  11: **return** EXPIRED  12: **end if**  13: (jwt, d, kb) ← split(P)  14: **if** P is malformed **then**  15: **return** FAIL(INVALID_SIGNATURE)  16: **end if**  17: pk ← the public key of the device s.device_id*   // device signature*  18: **if** verifyJws(kb, pk) fails, or kb.sd_hash ≠ base64url(SHA-256(jwt ‖ "~" ‖ d ‖ "~")), or jwt.cnf ≠ pk **then**  19: **return** FAIL(INVALID_SIGNATURE)  20: **end if**  21: iss ← the issuer registered for jwt.iss*   // issuer signature*  22: **if** iss = NULL, or iss is not active, or verifyJws(jwt, iss.public_key) fails, or base64url(SHA-256(d)) is not in jwt._sd **then**  23: **return** FAIL(INVALID_SIGNATURE)  24: **end if**  25: **if** claimName(d) ≠ s.predicate_code or claimValue(d) ≠ true **then**  26: **return** FAIL(NO_VALID_CREDENTIAL)  27: **end if**  28: **if** kb.aud ≠ sid or kb.nonce ≠ s.nonce **then***   // nonce and session binding*  29: **return** FAIL(REPLAY)  30: **end if**  31: **if** consumeNonce(sid, now) = false **then***   // Algorithm 3*  32: logWarn("concurrent submission")  33: **return** ERROR(SESSION_NOT_OPEN)  34: **end if**  35: **if** now - kb.iat > T_proof **then***   // proof age*  36: **return** FAIL(PROOF_TOO_OLD)  37: **end if**  38: **if** jwt.exp ≤ now **then***   // credential expiry*  39: **return** FAIL(CREDENTIAL_EXPIRED)  40: **end if**  41: **if** the credential jwt.jti is in the revocation registry, or the device s.device_id is in it, **then**  42: **return** FAIL(REVOKED)  43: **end if**  44: **return** recordOutcome(s, VERIFIED, SHA-256(P), iss.id)*   // TXN-001* |

**Time complexity: **O(|P| + log n) for a proof of length |P| and n rows in the revocation registry. The cost is parsing and one SHA-256 pass over the proof, two RSA verifications, and indexed lookups.

**Space complexity: **O(|P|). Only the parsed proof and a few records are held in memory.

### 5.1.3 ALG-003 ConsumeNonce

**Objective: **Mark the nonce of a session as used exactly once, even when two submissions arrive at the same time.

**Constraints: **The operation is one atomic step. No separate table of used nonces exists (TXN-002).

**Assumptions: **The session is in status PENDING when a valid proof is first submitted. The database isolates concurrent updates of the same row.

| **Algorithm 3****:**** ConsumeNonce** |
| --- |
| **Input: **sid, the session ID; now, the server time. |
| **Output: **true if this call consumed the nonce, false if it was already used or the session is not PENDING. |
| 1: in one atomic step, find the session with ID sid whose status is PENDING and whose nonce_used_at is empty, and set nonce_used_at ← now and status ← VERIFYING  2: rows ← the number of sessions changed by step 1*   // 0 or 1*  3: **return** (rows = 1) |

**Time complexity: **O(log n) for n sessions, one update through the primary key index. When two calls race, one changes the session and the other finds no matching session.

**Space complexity: **O(1). No data structure grows with the input.

### 5.1.4 ALG-004 ComputeCredentialStatus

**Objective: **Compute the status of each wallet credential as Valid, Expired, or Revoked, and bring the local revocation data up to date when a connection exists.

**Constraints: **Status is computed and never stored (Section 4.4.2). Proof generation uses the local computation only and makes no network call (FR-025).

**Assumptions: **Revoked is permanent and takes precedence over Expired. If the revocation request fails, the local data is used and the revocation shows the next time the wallet is opened with a connection (FR-018).

| **Algorithm 4****:**** ComputeCredentialStatus (refreshWallet)** |
| --- |
| **Input: **C, the credential records in the local database; now, the current time; online, whether a connection to the backend is available. |
| **Output: **A map from each credential ID to VALID, EXPIRED, or REVOKED. |
| 1: **if** online = true **then**  2: R ← fetchRevocations(IDs of the credentials in C with revoked_at = NULL)*   // IF-002, empty set on failure*  3: **for each** r in R **do**  4: set revoked_at of the credential r.credential_id to r.revoked_at  5: **end for**  6: **end if**  7: **for each** c in C **do**  8: status[c.credential_id] ← statusOf(c, now)*   // Algorithm 4.1*  9: **end for**  10: **return** status |

| **Algorithm 4.1****:**** statusOf** |
| --- |
| **Input: **c, a credential record; now, the current time. |
| **Output: **VALID, EXPIRED, or REVOKED. |
| 1: **if** c.revoked_at ≠ NULL **then**  2: **return** REVOKED  3: **end if**  4: **if** now ≥ c.expires_at **then**  5: **return** EXPIRED  6: **end if**  7: **return** VALID |

**Time complexity: **statusOf is O(1). refreshWallet is O(m) for m credentials plus one request to the backend.

**Space complexity: **O(m) for the result map and the list of identifiers sent to the backend

### 5.1.5 ALG-005 ExpireSessions

**Objective: **Close every verification session whose response window has ended with one EXPIRED outcome.

**Constraints: **Each session is closed in its own atomic step (TXN-001). The response window is 120 seconds from session creation by default (BR-022). The sweep interval is a configuration parameter.

**Assumptions: **A session in VERIFYING is not expired here, because Algorithm 2 already holds it. A history entry exists only for a session that reached a device.

| **Algorithm 5****:**** ExpireSessions** |
| --- |
| **Input: **now, the server time; sid0, one session ID to check, or NULL to sweep all sessions. |
| **Output: **The number of sessions closed as EXPIRED. |
| 1: **if** sid0 ≠ NULL **then**  2: S ← [sid0]  3: **else**  4: S ← IDs of the sessions with status CREATED or PENDING and expires_at ≤ now*   // IDX-017*  5: **end if**  6: count ← 0  7: **for each** id in S **do**  8: lock the session id so that no other step can change it*   // atomic step begins*  9: s ← the locked session  10: **if** s.status is CREATED or PENDING, and s.expires_at ≤ now **then**  11: o ← record the outcome (s.id, EXPIRED, now)  12: **if** s.device_id ≠ NULL **then**  13: create the history entry (owner of s.device_id, o, name of the Service Provider of s)  14: **end if**  15: s.status ← CLOSED  16: count ← count + 1  17: **end if**  18: release the lock and save the changes together*   // atomic step ends (TXN-001)*  19: **end for**  20: **return** count |

**Time complexity: **O(k log n) for k expired sessions among n sessions, using the index on (status, expires_at). The re-read under the lock stops an outcome from being written twice when the End User answers at the moment the window closes.

**Space complexity: **O(k) for the list of candidate IDs. Each atomic step handles one session.

### 5.1.6 ALG-006 ValidateQrChallenge

**Objective: **Accept a scanned QR code only if it exists, matches the expected purpose, has not been used, and has not expired, and mark it as used.

**Constraints: **A code is single-use and valid for 120 seconds by default (BR-002, BR-022). Checking and marking happen in one atomic step.

**Assumptions: **The caller applies the effect of the purpose after validation: a pairing record for PAIRING, a signature check by Algorithm 7 for PORTAL_SIGNIN, and registration of the new device for RECOVERY.

| **Algorithm 6****:**** ValidateQrChallenge** |
| --- |
| **Input: **v, the challenge value read from the code; purpose, the expected purpose (PAIRING, PORTAL_SIGNIN, or RECOVERY); now, the server time. |
| **Output: **The challenge record, or ERROR with INVALID_CODE, CODE_USED, or CODE_EXPIRED. |
| 1: row ← in one atomic step, find the code with challenge = v and the given purpose, whose used_at is empty and whose expires_at is later than now, and set used_at ← now  2: **if** row ≠ NULL **then**  3: **return** row  4: **end if**  5: old ← the code record with challenge = v  6: **if** old = NULL or old.purpose ≠ purpose **then**  7: logWarn("invalid code")  8: **return** ERROR(INVALID_CODE)  9: **end if**  10: **if** old.used_at ≠ NULL **then**  11: **return** ERROR(CODE_USED)  12: **end if**  13: **return** ERROR(CODE_EXPIRED) |

**Time complexity: **O(log n) for n challenges, using the unique index on the challenge.

**Space complexity: **O(1). At most two records are held.

### 5.1.7 ALG-007 AuthenticateDeviceChallenge

**Objective: **Authenticate an End User by checking that a challenge was signed with the key of a known, unrevoked device.

**Constraints: **No password is used (BR-016). The backend never sees a private key. The challenge is single-use and unexpired.

**Assumptions: **The caller has already consumed the challenge, through Algorithm 6 for portal codes. A device is paired when it has at least one active pairing, which applies to the portal sign-in only (FR-036). The caller issues the short-lived access token or portal session after AUTH_OK.

| **Algorithm 7****:**** AuthenticateDeviceChallenge** |
| --- |
| **Input: **ch, the challenge with its value and purpose; d, the claimed device ID; sigma, the signature of the challenge value made by the phone. |
| **Output: **AUTH_OK with the End User ID and device ID, or ERROR with UNKNOWN_DEVICE, DEVICE_REVOKED, INVALID_SIGNATURE, or NOT_PAIRED. |
| 1: dev ← the device with ID d  2: **if** dev = NULL **then**  3: **return** ERROR(UNKNOWN_DEVICE)  4: **end if**  5: **if** the device d is in the revocation registry **then**  6: **return** ERROR(DEVICE_REVOKED)  7: **end if**  8: **if** verifySignature(ch.value, sigma, dev.public_key) fails **then**  9: **return** ERROR(INVALID_SIGNATURE)  10: **end if**  11: **if** ch.purpose = PORTAL_SIGNIN and d has no active pairing **then**  12: **return** ERROR(NOT_PAIRED)  13: **end if**  14: **return** AUTH_OK(dev.end_user_id, d) |

**Time complexity: **O(1). Three indexed lookups and one RSA verification.

**Space complexity: **O(1). One device record and one signature are held.

### 5.1.8 ALG-008 AcceptIssuerRevocation

																 

**Objective: **Add a credential to the revocation registry only when the issuer that signed that credential sends a validly signed revocation request.

**Constraints: **Revocation is permanent and no code path deletes an entry (BR-019). A repeated request does not fail (TXN-005). Rejected requests are audited (SEC-009).

**Assumptions: **The credential metadata was registered with the backend at issuance (FR-007). The issuer signs the raw request body. A failed push notice is logged and does not undo the revocation (ERR-005).

| **Algorithm 8****:**** AcceptIssuerRevocation** |
| --- |
| **Input: **B, the raw request body naming issuer_code and credential_id; sigma, the issuer signature over B; now, the server time. |
| **Output: **ACCEPTED, or ERROR with UNKNOWN_ISSUER, INVALID_SIGNATURE, or NOT_ISSUED_BY_SENDER. |
| 1: iss ← the issuer registered for B.issuer_code  2: **if** iss = NULL or iss is not active **then**  3: **return** reject(UNKNOWN_ISSUER)*   // Algorithm 8.1*  4: **end if**  5: **if** verifySignature(B, sigma, iss.public_key) fails **then**  6: **return** reject(INVALID_SIGNATURE)  7: **end if**  8: cr ← the credential record with ID B.credential_id  9: **if** cr = NULL or cr.issuer_id ≠ iss.id **then**  10: **return** reject(NOT_ISSUED_BY_SENDER)  11: **end if**  12: inserted ← add the revocation entry (B.credential_id, ISSUER_REQUEST, iss.id, now), unless one already exists for this credential*   // TXN-005*  13: **if** inserted = true **then**  14: audit(REVOCATION_ADDED)  15: notify(cr.device_id, "credential revoked")  16: **end if**  17: **return** ACCEPTED |

| **Algorithm 8.1****:**** reject** |
| --- |
| **Input: **code, the error code. |
| **Output: **ERROR(code). |
| 1: audit(REVOCATION_REJECTED)  2: logWarn(code)  3: **return** ERROR(code) |

**Time complexity: **O(|B| + log n). One RSA verification over the body, indexed lookups, and one indexed insert.

**Space complexity: **O(|B|). The request body and a few records are held.

																

### 5.1.9 ALG-009 RotateApiKey

**Objective: **Replace the active API key of a Service Provider with a new random key and invalidate the old one at the same moment.

**Constraints: **The key is a 256-bit random value, shown once and stored only as a SHA-256 hash with a lookup prefix (NFR-018). There is never a moment with two active keys or none (TXN-004, BR-009, IDX-014).

**Assumptions: **The Service Provider is authenticated on the portal. Generating the first key uses the same procedure, and the revoking step then changes nothing. A request is authenticated by finding the stored key by prefix and comparing hashes with a constant-time comparison.

| **Algorithm 9****:**** RotateApiKey** |
| --- |
| **Input: **spid, the Service Provider ID; now, the current time. |
| **Output: **The new API key in clear text, returned once to the caller. |
| 1: mark the active API key of spid, **if** any, as revoked: revoked_at ← now*   // atomic step begins (TXN-004)*  2: **repeat**  3: key ← base64url(randomBytes(32))*   // 256-bit random value*  4: prefix ← the first 8 characters of key  5: **until** no stored API key has this prefix*   // IDX-013*  6: store the new key (spid, prefix, hex(SHA-256(key)), now)  7: audit(API_KEY_ROTATED)  8: save the changes of steps 1 to 6 together*   // atomic step ends*  9: **return** key |

**Time complexity: **O(1) database operations and one SHA-256 over 32 bytes. The expected number of prefix retries is negligible.

**Space complexity: **O(1). One key and one hash are held.

## 5.2 External APIs/SDKs

Table 5.2 lists the third-party APIs and SDKs that the implementation uses, with the installed version and the functions or classes called. 

***Table 5.2: External APIs and SDKs***

| ID | Name and Version | Purpose of Usage | Function or Class Used | Component |
| --- | --- | --- | --- | --- |
| EXT-001 | Android Keystore system, Android 7.0 (API level 24) or later | Generate the device key pair and protect the credential encryption key (CON-008, CON-009) | KeyPairGenerator (“AndroidKeyStore” provider), KeyGenParameterSpec, Signature (SHA256withRSA), reached through EXT-002 and EXT-003 | CMP-006 |
| EXT-002 | react-native-biometrics, version to be pinned (TBD-002) | Device key creation and biometric check (FR-002, FR-015) | ReactNativeBiometrics, createKeys, biometricKeysExist, isSensorAvailable; createSignature for signing | CMP-001, CMP-006 |
| EXT-003 | react-native-keychain, version to be pinned (TBD-002) | Hold the credential encryption key (FR-012) | getGenericPassword, setGenericPassword, ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY | CMP-006 |
| EXT-004 | react-native-sqlite-storage, version to be pinned (TBD-002) | Local credentials and profile_attributes tables (Section 4.4.2) | SQLite.enablePromise, SQLite.openDatabase, SQLiteDatabase, Transaction | CMP-002, CMP-006 |
| EXT-005 | @react-native-firebase/messaging, version to be pinned (TBD-002) | Receive request notifications and refresh the push token | requestPermission, onMessage, setBackgroundMessageHandler, onNotificationOpenedApp, getInitialNotification, getToken, onTokenRefresh | CMP-003 |
| EXT-006 | Camera QR scanning library, not yet selected (TBD-002) | Scan pairing, sign-in, and recovery codes (HI-001) | To be selected | CMP-001 |
| EXT-007 | firebase-admin 13.10.0 | Send request and revoked-credential notifications (SI-006) | initializeApp, getMessaging, messaging.send, messaging.sendEachForMulticast | CMP-022 |
| EXT-008 | jose 6.2.10 | Sign and verify JWTs for sessions and tokens, and RS256 operations of the SD-JWT package | SignJWT, jwtVerify | CMP-012, CMP-013, CMP-027 |
| EXT-009 | bcryptjs 2.4.3 | Salted password hashing, cost factor 12 (FR-001, FR-039, NFR-018) | hash, compare | CMP-013, CMP-018 |
| EXT-010 | Node.js crypto module (built in, Node.js 20 or later) | Signature verification, random keys, hashing (ALG-007, ALG-009) | createVerify, randomBytes; createHash for API key hashing | CMP-013, CMP-018, CMP-020 |
| EXT-011 | Prisma 6.19.3 (CLI and @prisma/client) | Queries, migrations, and transactions on PostgreSQL (TXN-001 to TXN-005) | PrismaClient, findUnique, findFirst, findMany, create, update, updateMany, upsert, count; $transaction | CMP-024 |
| EXT-012 | PostgreSQL 16 (image postgres:16-alpine) | Server database, reached only through EXT-011 (SI-001) | None | CMP-025 |
| EXT-013 | Express.js 5.2.1 with helmet 8.3.0, cors 2.8.6, and morgan 1.12.0 | Routes, security headers, cross-origin rules, and request logging (SI-005) | express, Router, router.get, router.post, router.put, helmet, cors, morgan | CMP-012 |
| EXT-014 | Zod 4.5.4 | Validate every route input (SEC-014) | z.object, z.string, z.array, z.record, z.enum, safeParse | CMP-012 |
| EXT-015 | uuid 14.0.2 | Generate session and request identifiers | v4 | CMP-019 |
| EXT-016 | Chrome Extensions API, Manifest V3, current stable Chrome | Detect requests, relay them, show notifications, keep the pairing secret (SI-002) | chrome.runtime.sendMessage, chrome.runtime.onMessage, chrome.storage.local.get, set, remove, chrome.storage.onChanged, chrome.notifications.create, clear, onClicked, chrome.tabs.sendMessage, chrome.tabs.create | CMP-007, CMP-008, CMP-009 |
| EXT-017 | Next.js 14.2.35 with React 18.3.1 | End User and Service Provider portals | App Router pages, route handlers, middleware | CMP-010, CMP-011 |
| EXT-018 | qrcode.react 3.2.0 | Render QR codes in the portal | QRCodeCanvas | CMP-010 |
| EXT-019 | Jest 29.7.0, ts-jest 29.4.12, and supertest 7.2.2 | Automated tests of the backend (NFR-023) | describe, it, expect, request | Test environment |
| EXT-020 | SMTP mail library, not yet selected (TBD-003) | Confirmation emails (CI-001, CI-006) | To be selected | CMP-022 |
| EXT-021 | Nginx 1.25 (image nginx:1.25-alpine) | Reverse proxy that terminates TLS 1.3 (CON-012) | listen, proxy_pass; ssl_protocols and ssl_certificate | Deployment |
| EXT-022 | Docker Engine v29.8.2 and Docker Compose v5.6.0 | Run the backend, portal, issuers, and database (ADR-011) | docker compose up, docker compose logs | Deployment |

## 5.3 REST API Specification

The backend server, the four Credential Issuer services, and the Next.js portal expose the routes below. Routes are grouped by the interface of Table 4.8 that they belong to. IF-010 is the push service and has no REST route. Table 5.3 defines the authentication types.

**Conventions:** Backend and issuer routes use JSON. A success response has the form { success: true, data, timestamp }. An error response has the form { success: false, error, timestamp }. A path that matches no route returns 404 with the message “Route not found”, and an unexpected error returns 500. Validation errors return 400 on the account, user, and issuer routes and 422 on all other routes. A rate limiter for all routes (SEC-006, SEC-007, NFR-019) is added in Sprint 2 and is not repeated in each row.

***Table 5.3: Authentication Types***

| Type | Mechanism | Used By |
| --- | --- | --- |
| None | No credential. Rate limited by source address once the limiter exists. | Health, registry reads, account creation, QR challenge creation, issuer routes |
| Device JWT | JWT issued after the device signs a challenge (API-020, API-029), verified by the verifyJWT middleware. | Phone calls |
| Portal JWT | JWT issued by API-018 or by API-024 after QR sign-in, carried in the portal session. | Portal calls of the End User and the Service Provider |
| API key | Header x-api-key with the Service Provider key (FR-040). | Service Provider backend calls |
| Pairing token | Token issued when a pairing completes and bound to the paired device (Table 4.36). | Extension calls |
| Poll secret | Header X-Poll-Secret with the secret created with a QR challenge. | Browser or portal page waiting for a scan |
| Issuer signature | Header X-Issuer-Signature with a base64 RSA-SHA256 signature over the raw request body. | Revocation requests (ALG-008) |

***Table 5.4: Operational Routes***

| API ID | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| API-001 | GET | /health | Liveness of the backend server | None | None | 200 { status, timestamp, environment, version } | 500 |
| API-002 | GET | /health (each issuer service) | Liveness of an issuer service | None | None | 200 { status, service, timestamp } | 500 |

***Table 5.5: Credential Issuer Routes (IF-001)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-003 | IF-001 | POST | /api/v1/credentials/nadra/verify | Start national identity issuance and open a 5-minute session | None | { cnic: “12345-1234567-1” format, phone: 10 to 15 characters } | 200 { data: { session_id, status: “otp_sent” } } | 400 validation; 422 issuer error with code; 500 |
| API-004 | IF-001 | POST | /api/v1/credentials/nadra/verify-otp | Complete national identity issuance | None | { session_id: UUID, otp: 6 digits, user_public_key: PEM } | 200 { data: { credential } } | 400 validation; 401 invalid code; 404 session not found; 410 session expired; 500 |
| API-005 | IF-001 | POST | /api/v1/credentials/hec/verify (also /verify) | Issue an education credential | None | { degree_number, university, student_name, user_public_key: PEM } | 200 { data: { credential } } | 400 validation; 404 degree not found; 502 issuer backend error; 500 |
| API-006 | IF-001 | POST | /api/v1/credentials/au/scrape | Issue an enrollment credential. Limit 5 requests per minute per address. | None | { username, password, otp?: 6 digits, user_public_key: PEM } | 200 { data: { credential } } | 400 validation or error_code (LOGIN_FAILED, OTP_REQUIRED, OTP_FAILED, DATA_EXTRACTION_FAILED, NAVIGATION_FAILED, TIMEOUT); 429; 500 |
| API-007 | IF-001 | GET | /api/v1/credentials/linkedin/auth-url | Start employment issuance by returning the authorization address | None | None | 200 { data: { auth_url } } | 500 |
| API-008 | IF-001 | GET | /api/v1/credentials/linkedin/callback | Receive the authorization result and return to the application | None | Query code, state: UUID, error?, error_description?, user_public_key? | 302 redirect to the application address with status success, pending, or error | Failures return the error redirect |
| API-009 | IF-001 | POST | /api/v1/credentials/linkedin/issue | Issue an employment credential | None | { code, state: UUID, user_public_key: PEM } | 201 { data: { credential } } | 400 validation or authorization error; 500 |
| API-010 | IF-001 | GET | /.well-known/jwks.json (each issuer service, also under its credential prefix) | Publish the issuer public key | None | None | 200 { keys: [{ kty: “RSA”, use: “sig”, alg: “RS256”, kid, ... }] } | 503 key not provisioned; 500 |
| API-011 | IF-001 | POST | /api/v1/credentials/{nadra, hec, au, linkedin}/reverify | Re-verify an End User for account recovery and return a signed confirmation (FR-037) | None | The attribute values of the category | 200 { data: { confirmation } } | 400 validation; 401 identity not confirmed; 500 |

The path segments nadra, hec, au, and linkedin identify the national identity, education, enrollment, and employment issuer services. Each service signs credentials with the key that is registered for its category.

***Table 5.6: Registry and Metadata Routes (IF-002)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-012 | IF-002 | GET | /api/v1/issuers | List the recognized issuers (FR-004) | None | None | 200 { data: [issuer records] } | 500 |
| API-013 | IF-002 | GET | /api/v1/issuers/:id/public-key | Return the public key of one issuer | None | Path id | 200 { data: { public_key } } | 404 issuer not found |
| API-014 | IF-002 | POST | /api/v1/credential-records | Register the metadata of a stored credential (FR-007) | Device JWT | { credential_id: UUID, issuer_id: UUID, category, expires_at } | 201 { data: { registered_at } } | 401; 409 already registered; 422 validation or category differs from the issuer category |
| API-015 | IF-002 | POST | /api/v1/credential-records/revocation-status | Return the revoked credentials among the given IDs (ALG-004, FR-018) | Device JWT | { credential_ids: UUID[], at most 100 } | 200 { data: [{ credential_id, revoked_at }] } | 401; 422 |
| API-016 | IF-002 | POST | /api/v1/credential-records/:id/invalidate | Add the credential to the revocation registry after an attribute update (FR-013) | Device JWT | Path id | 200 { data: { revoked_at } }, also when already revoked (TXN-005) | 401; 403 not the owner; 404 |

***Table 5.7: Account, Device and Pairing Routes (IF-003)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-017 | IF-003 | POST | /api/v1/auth/register | Create an account with email and password (FR-001, FR-039) | None | { name, email, password: at least 8 characters } | 201 { data: { token, expires_at } } | 400 validation; 409 email already registered; 500 |
| API-018 | IF-003 | POST | /api/v1/auth/login | Log in with email and password, and first step of account recovery | None | { email, password } | 200 { data: { token, expires_at } } | 400 validation; 401 invalid email or password; 500 |
| API-019 | IF-003 | POST | /api/v1/users/register | Register the device and its public key (FR-002) | None | { user_id, public_key: RSA PEM, push_token, device_info? } | 201 { data: { user_id, registered_at } } | 400 validation; 500 |
| API-020 | IF-003 | POST | /api/v1/users/login | Log in a device with a signed challenge (ALG-007) | None | { user_id, challenge, signature } | 200 { data: { token, expires_at } } | 400 validation; 401 user not found or signature verification failed; 500 |
| API-021 | IF-003 | POST | /api/v1/users/challenge | Issue a single-use challenge, valid 60 seconds by default | None | { user_id } | 200 { data: { challenge, expires_at } } | 404 unknown device; 422 |
| API-022 | IF-003 | PUT | /api/v1/users/:id/push-token | Replace the push token of the device | Device JWT | { push_token } | 200 { data: null } | 400 validation; 401; 404 user not found; 500 |
| API-023 | IF-003 | POST | /api/v1/qr-challenges | Create a single-use QR challenge (FR-031, FR-036) | None | { purpose: PAIRING or PORTAL_SIGNIN, browser_label?: up to 60 characters } | 201 { data: { id, challenge, poll_secret, expires_at } } | 422; 429 |
| API-024 | IF-003 | GET | /api/v1/qr-challenges/:id | Poll the state of a QR challenge | Poll secret | Path id | 200 { data: { status: PENDING, COMPLETED, or EXPIRED, token? } }. The token is the pairing token or the portal JWT and is returned once. | 401 wrong secret; 404 |
| API-025 | IF-003 | POST | /api/v1/qr-challenges/redeem | Complete a pairing or a portal sign-in from the phone (ALG-006, ALG-007) | Device JWT | { challenge, signature?: over the challenge value, required for sign-in } | 200 { data: { purpose, status: “COMPLETED” } } | 400 INVALID_CODE; 401 invalid signature; 403 DEVICE_REVOKED or NOT_PAIRED; 409 CODE_USED; 410 CODE_EXPIRED |
| API-026 | IF-003 | GET | /api/v1/pairings | List the paired browsers and devices (FR-038) | Portal JWT | None | 200 { data: [{ id, browser_label, device_info, created_at, revoked_at }] } | 401 |
| API-027 | IF-003 | DELETE | /api/v1/pairings/:id | Revoke a pairing (FR-038) | Portal JWT | Path id | 200 { data: null } | 401; 404 |
| API-028 | IF-003 | POST | /api/v1/recovery/confirm | Submit the signed issuer confirmations and revoke the previous device key (FR-037, BR-007, BR-024) | Portal JWT from API-018 | { confirmations: string[], one for each credential category held } | 200 { data: { recovery_challenge, expires_at } } | 400 INVALID_CONFIRMATION; 401; 422 |
| API-029 | IF-003 | POST | /api/v1/recovery/devices | Register the new device with the recovery code (FR-037) | Single-use recovery code | { challenge, public_key: RSA PEM, push_token, device_info? } | 201 { data: { device_id, token } } | 400 INVALID_CODE; 409 CODE_USED; 410 CODE_EXPIRED; 422 |

***Table 5.8: Session and Outcome Routes (IF-004)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-030 | IF-004 | POST | /api/v1/verification/sessions | Create a verification session. The backend generates the session ID and the nonce (FR-043). | API key | { predicate_code: catalog entry } | 201 { data: { session_id, nonce, expires_at } } | 401 invalid or rotated key; 422 predicate not in the catalog or not configured for this Service Provider |
| API-031 | IF-004 | GET | /api/v1/verification/sessions/:id/outcome | Read the outcome of a session (FR-045) | API key | Path id | 200 { data: { session_id, status: PENDING or CLOSED, result?, failure_reason?, recorded_at? } } | 401; 403 session of another Service Provider; 404 |

***Table 5.9: Relay and Poll Routes (IF-005)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-032 | IF-005 | POST | /api/v1/verification/request | Relay a detected request. The backend checks the session and the nonce and notifies the device (FR-032, FR-019). | Pairing token | Target { session_id, nonce }. Today { verifierId, verifierName, requestedFields: 1 to 20 entries, nonce: 8 to 512 characters, callbackUrl?, pageUrl }. | 200 { data: { session_id, status: PENDING, notification_sent, expiresAt } } | 401; 404 SESSION_NOT_FOUND; 409 SESSION_NOT_OPEN; 422 validation; 500 |
| API-033 | IF-005 | GET | /api/v1/verification/request/:id | Poll the outcome of a relayed request (FR-034, FR-045) | Today none. Target pairing token. | Path id: UUID | 200 { data: { status: PENDING, VERIFIED, FAILED, DECLINED, or EXPIRED, failure_reason? } }. | 400 invalid ID; 404 NOT_FOUND; 500 |

***Table 5.10: Response and Proof Routes (IF-006)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-034 | IF-006 | GET | /api/v1/verification/pending | List the pending requests of the device (FR-020, ERR-005) | Device JWT | None | 200 { data: [{ session_id, platform_name, predicate_label, expires_at }] } | 401 |
| API-035 | IF-006 | POST | /api/v1/verification/submit-proof | Submit the proof for verification (FR-027, FR-044, ALG-002) | Device JWT | { session_id: UUID, proof: string } | 200 { data: { domain, displayName, prefix, createdAt } } | 401; 404 SESSION_NOT_FOUND; 409 SESSION_NOT_OPEN; 422 validation; 500 |
| API-036 | IF-006 | POST | /api/v1/verification/reject/:id | Decline a request (FR-023) | Device JWT | Path id | 200 { data: { status: “rejected” } } | 400; 401; 404 NOT_FOUND; 409 INVALID_STATUS; 500 |
| API-037 | IF-006 | POST | /api/v1/verification/fail/:id | Report that no valid credential carries the requested claim (FR-025) | Device JWT | { reason: “NO_VALID_CREDENTIAL” } | 200 { data: { result: “FAILED” } } | 401; 404; 409 session not open; 422 |

***Table 5.11: History Routes (IF-007)***

| **API ID** | **IF** | **Method** | **Endpoint** | **Purpose** | **Authentication** | **Request** | **Success Response** | **Errors** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-038 | IF-007 | GET | /api/v1/verification/history | List the history of the End User, newest first (FR-028, FR-029) | Device JWT or Portal JWT | Query page (at least 1), limit (1 to 100) | 200 { data: [entries], page, limit, total } | 401; 422; 500 |
| API-039 | IF-007 | DELETE | /api/v1/verification/history/:id | Delete one history entry (FR-030) | Device JWT or Portal JWT | Path id | 200 { data: null } | 401; 404 |
| API-040 | IF-007 | DELETE | /api/v1/verification/history | Clear the history of the End User (FR-030) | Device JWT or Portal JWT | None | 200 { data: { deleted } } | 401 |

***Table 5.12: Revocation Request Route (IF-008)***

| **API ID** | **IF** | **Method** | **Endpoint** | **Purpose** | **Authentication** | **Request** | **Success Response** | **Errors** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-041 | IF-008 | POST | /api/v1/revocations | Revoke a credential on the request of its issuer (FR-017, ALG-008) | Issuer signature | { issuer_code, credential_id: UUID } | 200 { data: { credential_id, status: “REVOKED” } }, also when already revoked | 401 UNKNOWN_ISSUER or INVALID_SIGNATURE; 403 NOT_ISSUED_BY_SENDER; 422 |

***Table 5.13: Service Provider Portal Routes (IF-009)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-042 | IF-009 | POST | /api/v1/verifiers | Register the platform of a Service Provider and create its first API key | Portal JWT | { domain: 1 to 255 characters, displayName: 1 to 120 characters } | 201 { data: { domain, displayName, apiKey, trusted, createdAt } } | 401; 409 domain already registered; 422; 500 |
| API-043 | IF-009 | GET | /api/v1/verifiers/api-key | Show the key data of a platform (FR-040) | Portal JWT | Query domain | Target 200 { data: { domain, displayName, prefix, createdAt } }. Today the body carries the full apiKey. | 401; 404 no verifier for the domain; 422 |
| API-044 | IF-009 | POST | /api/v1/verifiers/api-key/regenerate | Rotate the API key (FR-040, ALG-009) | Portal JWT | { domain } | 200 { data: { domain, displayName, apiKey, trusted, createdAt } }. The key is shown once. | 401; 404; 422; 500 |
| API-045 | IF-009 | GET | /api/v1/verifiers/requirements | Read the configured predicate claims (FR-041) | Portal JWT | Query domain | 200 { data: { predicate_codes } } | 401; 404 |
| API-046 | IF-009 | PUT | /api/v1/verifiers/requirements | Configure the required predicate claims (FR-041) | Portal JWT | { domain, predicate_codes: at least one catalog entry } | 200 { data: { predicate_codes } } | 401; 404; 422 entry not in the catalog |
| API-047 | IF-009 | GET | /api/v1/analytics/verifications | Totals and recent verifications of the Service Provider (FR-042) | Portal JWT. | None | 200 { data: { total, recent } } | 401 invalid credential; 500 |
| API-048 | IF-009 | GET | /api/v1/analytics/recent | Verification log of the Service Provider (FR-042) | Portal JWT. | None | 200 { data: [log entries] } | 401 invalid credential; 500 |

***Table 5.14: Portal Server Routes (IF-003, IF-009)***

| API ID | IF | Method | Endpoint | Purpose | Authentication | Request | Success Response | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-049 | IF-003, IF-009 | POST | /api/auth?action=login | Forward the login to API-018 and set the session cookie | None | { email, password } | 200 { success: true } and the session cookie | Backend status forwarded; 400 invalid body or unknown action; 500 |
| API-050 | IF-003, IF-009 | POST | /api/auth?action=register | Forward the registration to API-017 and set the session cookie when a token is returned | None | { name, email, password } | 200 { success: true, autoLogin } | Backend status forwarded; 400; 500 |
| API-051 | IF-003, IF-009 | POST | /api/auth?action=logout | Clear the session cookie | None | None | 200 { success: true } | 400 unknown action |

## 5.4 Implemented User Interface

This section presents the screens of the three user-facing subsystems: the Android application, the Chrome extension popup, and the web portal. Each screen is shown as a screenshot of the running system, followed by its purpose, user role, main controls, and related requirements. The screens follow the design of Section 4.5 and use its visual tokens. Table 5.15 maps each figure to its screen. The figure number equals the screen number.

***Table 5.15: Screen to Figure Map***

| Figure | Screen ID and Name | Subsystem | User or Role | Related FR or UC |
| --- | --- | --- | --- | --- |
| Fig. 5.1 | SCR-001 Registration | Mobile application | End User | FR-001, FR-002; UC-001 |
| Fig. 5.2 | SCR-002 Credential Wallet | Mobile application | End User | FR-010, FR-015, FR-016, FR-018; UC-005 |
| Fig. 5.3 | SCR-003 Credential Detail | Mobile application | End User | FR-010, FR-011, FR-013, FR-014; UC-005 |
| Fig. 5.4 | SCR-004 Add Credential | Mobile application | End User | FR-006; UC-003 |
| Fig. 5.5 | SCR-005 Attribute Entry | Mobile application | End User | FR-006, FR-007, FR-008; UC-003, UC-005 |
| Fig. 5.6 | SCR-006 Profile | Mobile application | End User | FR-009, FR-013, FR-014; UC-005 |
| Fig. 5.7 | SCR-007 Scan QR Code | Mobile application | End User | FR-003, FR-036, FR-037; UC-002, UC-007, UC-013 |
| Fig. 5.8 | SCR-008 Verification Request | Mobile application | End User | FR-020, FR-021, FR-024; UC-004 |
| Fig. 5.9 | SCR-009 Proof Progress and Result | Mobile application | End User | FR-022, FR-025, FR-026, FR-027; UC-004 |
| Fig. 5.10 | SCR-010 Verification History | Mobile application | End User | FR-028, FR-029, FR-030; UC-006 |
| Fig. 5.11 | SCR-011 Extension Popup | Chrome extension | End User | FR-003, FR-031, FR-033, FR-034; UC-002 |
| Fig. 5.12 | SCR-012 Role Selection | Web portal | Visitor | FR-035 |
| Fig. 5.13 | SCR-013 End User Sign-In | Web portal | End User | FR-036; UC-013 |
| Fig. 5.14 | SCR-014 End User Dashboard | Web portal | End User | FR-038; UC-006, UC-013 |
| Fig. 5.15 | SCR-015 End User History | Web portal | End User | FR-028, FR-029, FR-030; UC-006 |
| Fig. 5.16 | SCR-016 Account Recovery | Web portal | End User | FR-037; UC-007 |
| Fig. 5.17 | SCR-017 Service Provider Registration and Login | Web portal | Service Provider | FR-039; UC-008 |
| Fig. 5.18 | SCR-018 Service Provider Dashboard | Web portal | Service Provider | FR-042; UC-010 |
| Fig. 5.19 | SCR-019 Verification Requirements | Web portal | Service Provider | FR-041; UC-008 |
| Fig. 5.20 | SCR-020 API Keys | Web portal | Service Provider | FR-040; UC-009 |

### 5.4.1 Mobile Application

Fig. 5.1: Registration (SCR-001)

**Fig. 5.1: Registration (SCR-001) -** The End User creates an account with a name, an email address, and a password. Errors appear inline under each field. While the device key pair is generated in Android Keystore and the public key is sent to the backend server, the screen shows progress. The End User is logged in when setup completes.

Fig. 5.2: Credential Wallet (SCR-002)

Fig. 5.3: Credential Detail (SCR-003)

**Fig. 5.2: Credential Wallet (SCR-002)**** -***** ***The wallet opens after in-app authentication and lists one card per credential. The card header carries the category color, the category name, and the issuer. A status badge shows Valid, Expired, or Revoked as a color and a text label, together with the expiry date. The Add Credential and Scan QR buttons and the bottom navigation are on this screen.

**Fig. 5.3: Credential Detail (SCR-003)**** -*** *The screen shows the category, issuer, status, expiry, and the conditions issued in the credential. Update starts the invalidation and re-issuance process. Delete asks for confirmation and removes the credential from the device but not its entry in the revocation registry.

Fig. 5.5: Attribute Entry (SCR-005)

Fig. 5.4: Add Credential (SCR-004)

**Fig. 5.4: Add Credential (SCR-004)**** - **The End User chooses the attribute category from four cards: National Identity, Education, Enrollment, and Employment. Each card uses the color of its category.

**Fig. 5.5: Attribute Entry (SCR-005)**** -** The fields depend on the chosen category, and national identity information can be uploaded. Missing or invalid values are marked before submission. After submission the screen shows progress and then a success message or the reason given by the issuer. The same screen is used to update an attribute value.

Fig. 5.7: Scan QR Code (SCR-007)

Fig. 5.6: Profile (SCR-006)

**Fig. 5.6: Profile (SCR-006)**** - **The screen shows the name, the email address, and the submitted attributes. Editing an attribute that underlies a credential invalidates that credential and requests a new one from the issuer.

**Fig. 5.7: Scan QR Code (SCR-007)**** -** The camera preview with a scan frame reads the QR code for device pairing, portal sign-in, or account recovery. The screen shows the result of the scan and a Retry action.

Fig. 5.9: Proof Progress and Result (SCR-009)

Fig. 5.8: Verification Request (SCR-008)

**Fig. 5.8: Verification Request (SCR-008)**** - **This screen opens from the push notification. It shows only the name of the requesting platform and the requested condition in plain language, with a countdown for the response window. Decline needs one tap. Approve opens the device authentication prompt. No stored value is displayed.

**Fig. 5.9: Proof Progress and Result (SCR-009)**** -*** *After authentication the screen shows the steps authenticating, generating the proof, and sending. A failure shows a plain message within 5 seconds and a Retry action while the response window is open.

Fig. 5.10: Verification History (SCR-010)

**Fig. 5.10: Verification History (SCR-010)**** - **The screen lists past requests, newest first, with the platform name, the requested condition, the date and time, and the outcome. An entry can be deleted, and Clear All asks for confirmation.

### 5.4.2 Chrome Extension

Fig. 5.11: Extension Popup (SCR-011) (From left to right: not paired, paired, request pending, and result)

**Fig. 5.11: Extension Popup (SCR-011)**** -** The popup shows the pairing QR code with its remaining validity, the pairing status, the platform and condition of a pending request, and the final result: Verified, Failed, Declined, or Expired. A revoked pairing returns the popup to the not-paired state.

### 5.4.3 Web Portal

Fig. 5.12: Role Selection (SCR-012)

**Fig. 5.12: Role Selection (SCR-012)**** -*** *The visitor continues as an End User or as a Service Provider. Each choice leads to its own sign-in method and dashboard.

Fig. 5.13: End User Sign-In (SCR-013)

**Fig. 5.13: End User Sign-In (SCR-013) -*** *The portal shows a QR code that carries a challenge, with a countdown. The paired phone signs the challenge and the portal opens the dashboard. No password field is shown. A link leads to account recovery.

Fig. 5.14: End User Dashboard (SCR-014)

**Fig. 5.14: End User Dashboard (SCR-014)**** -*** *The dashboard lists the platforms that received a verification, the paired browsers and devices with a Revoke action and confirmation, and the latest history entries.

Fig. 5.15: End User History (SCR-015)

**Fig. 5.15: End User History (SCR-015) - **The page shows the same entries and actions as the mobile history screen, so an entry deleted on one client disappears on the other.

Fig. 5.16: Account Recovery (SCR-016)

**Fig. 5.16: Account Recovery (SCR-016)**** -*** *The page asks for the registration email and password, then for the re-verification with each issuer, and then shows a single-use QR code to scan on the new device. A completion message follows.

Fig. 5.17: Service Provider Registration and Login (SCR-017)

**Fig. 5.17: Service Provider Registration and Login (SCR-017)**** - **The Service Provider registers or logs in with a platform name, an email address, and a password. 

Fig. 5.18: Service Provider Dashboard (SCR-018)

**Fig. 5.18: Service Provider Dashboard (SCR-018)**** -*** *The log table shows time, session ID, requested condition, and outcome for each verification. It shows nothing that identifies the End User. The integration snippet can be copied from the same page, and links lead to the requirements and API key pages.

Fig. 5.19: Verification Requirements (SCR-019)

***Fig. 5.19: Verification Requirements (SCR-019)****** -**** *The nine predicate claims of the catalog are grouped by category with a checkbox for each. Save stores the requirements that apply to later verification sessions.

Fig. 5.20: API Keys (SCR-020)

**Fig. 5.20: API Keys (SCR-020)**** -** Generate API Key shows the new key once with a Copy action. Rotate API Key asks for confirmation and invalidates the previous key immediately.

## 5.5 Deployment

NexusID is deployed as Docker Compose services on one Docker host. For the prototype this host is the team laptop, which is used for development, testing, and demonstration. Credentials and secret values are not recorded in this document or in the repository.

### 5.5.1 Environments

***Table 5.16: Environments***

| Environment | Host | Configuration | Purpose |
| --- | --- | --- | --- |
| Development | Team laptop | Compose development targets with the source folders mounted into the containers. All service ports are published for debugging. The extension is loaded unpacked in Chrome, and the application runs on a device or emulator. | Daily development and debugging |
| Test | Team laptop | Automated backend tests run with Jest and supertest against a separate PostgreSQL database named by DATABASE_URL_TEST. No external service is called. | Unit, functional, and integration tests of Chapter 6 |
| Demonstration | Team laptop | Compose with the production override: runtime targets, no source mounts, restart policy always, and only Nginx ports published, with TLS 1.3. | Sprint reviews, demos, and the measurement of non-functional targets |

A staging environment and a production environment are not used. Production-scale hosting is outside the scope of the prototype (Table 1).

### 5.5.2 Server Setup

***Table 5.17: Software on the Docker Host***

| Item | Version | Purpose |
| --- | --- | --- |
| Docker Engine | v29.8.2 | Runs the containers |
| Docker Compose | v5.6.0 | Starts and stops the services |
| Git | Current | Source control |
| Node.js | 20 or later | Runs the tests and the project scripts outside the containers |
| Local certificate tool | Current | Creates the certificate authority and the server certificate for TLS |

***Table 5.18: Compose Services***

| Service | Role | Image or Build | Internal Port | Published (Dev) | Published (Demo) | Volumes | Health check | Restart |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| postgres | Database (CMP-025) | postgres:16-alpine | 5432 | 5432 | None | postgres_data | pg_isready | unless-stopped, always in demonstration |
| backend | API, services, and data access (CMP-012 to CMP-024) | Build of services/backend, targets development and runtime, base node:20-alpine | 4000 | 4000 | None | Source and prisma folders in development only | GET /health (API-001) | unless-stopped, always in demonstration |
| issuer-nadra | National identity issuer (CMP-026) | Build of services/issuers/nadra | 4001 | 4001 | None | .keys, read-only | GET /health (API-002) | unless-stopped, always in demonstration |
| issuer-hec | Education issuer (CMP-026) | Build of services/issuers/hec | 4002 | 4002 | None | .keys, read-only | GET /health (API-002) | unless-stopped, always in demonstration |
| issuer-au | Enrollment issuer (CMP-026) | Build of services/issuers/air-university, base node:20-slim | 4003 | 4003 | None | .keys, read-only | GET /health (API-002) | unless-stopped, always in demonstration |
| issuer-linkedin | Employment issuer (CMP-026) | Build of services/issuers/linkedin | 4004 | 4004 | None | .keys, read-only | GET /health (API-002) | unless-stopped, always in demonstration |
| web | Portal (CMP-010, CMP-011) | Build of apps/web, targets development and runtime, base node:20-alpine | 3000 | 3000 | None | Source folders in development only | HTTP request to / | unless-stopped, always in demonstration |
| nginx | Reverse proxy | nginx:1.25-alpine | 80, 443 | 80 | 80, 443 | Configuration and certificate files, read-only | HTTP request to /health | unless-stopped, always in demonstration |

The services start in this order: postgres, then backend, then the four issuer services and web, then nginx. Each step waits for the healthcheck of the service before it. In the demonstration configuration only nginx accepts connections from outside the Docker network.

### 5.5.3 Reverse Proxy and TLS

Nginx terminates TLS for every connection from the phone, the browser, and the Service Provider server (CON-012). It accepts TLS 1.3 only. Plain HTTP on port 80 is redirected to HTTPS. A local certificate authority issues the server certificate for the host name used in the demonstration. Chrome trusts this authority on the host, and the development build of the application trusts it through its network security configuration. Nginx adds the X-Forwarded-For and X-Forwarded-Proto headers, and the backend trusts one proxy, so that the rate limit per source address (SEC-007) sees the address of the client.

***Table 5.19: Nginx Routing***

| Location | Upstream | Purpose |
| --- | --- | --- |
| /api/v1/credentials/nadra/ | issuer-nadra:4001 | National identity issuance and public key (API-003, API-004, API-010, API-011) |
| /api/v1/credentials/hec/ | issuer-hec:4002 | Education issuance and public key (API-005, API-010, API-011) |
| /api/v1/credentials/au/ | issuer-au:4003 | Enrollment issuance and public key (API-006, API-010, API-011) |
| /api/v1/credentials/linkedin/ | issuer-linkedin:4004 | Employment issuance and public key (API-007 to API-011) |
| /api/v1/ | backend:4000 | All other API routes |
| /health | backend:4000/health | Backend liveness (API-001) |
| / and /_next/ | web:3000 | Web portal |

The issuer services reach the backend server directly over the internal Docker network when they send revocation requests (API-041). The health route of each issuer (API-002) is not published and is checked inside the network.

### 5.5.4 Configuration and Secrets

Configuration is read from environment variables. Table 5.20 lists the variable names and no values.

***Table 5.20: Environment Variables***

| Service | Variable Names | Secret Names |
| --- | --- | --- |
| backend | DATABASE_URL, DATABASE_URL_TEST (tests only), JWT_SECRET, JWT_EXPIRES_IN, PORT, NODE_ENV, ALLOWED_ORIGINS, FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY | DATABASE_URL, JWT_SECRET, FIREBASE_PRIVATE_KEY |
| postgres | POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB | POSTGRES_PASSWORD |
| issuer-nadra | NADRA_PORT, ALLOWED_ORIGINS, NODE_ENV, NADRA_ISSUER_PRIVATE_KEY, NADRA_ISSUER_PUBLIC_KEY | NADRA_ISSUER_PRIVATE_KEY |
| issuer-hec | PORT, NODE_ENV, HEC_ISSUER_PRIVATE_KEY, HEC_ISSUER_PUBLIC_KEY | HEC_ISSUER_PRIVATE_KEY |
| issuer-au | PORT, ALLOWED_ORIGINS, AU_ISSUER_PRIVATE_KEY | AU_ISSUER_PRIVATE_KEY |
| issuer-linkedin | PORT, NODE_ENV, LINKEDIN_ISSUER_PRIVATE_KEY, LINKEDIN_ISSUER_PRIVATE_KEY_PATH, LINKEDIN_ISSUER_PUBLIC_KEY_PATH | LINKEDIN_ISSUER_PRIVATE_KEY |
| web | NEXT_PUBLIC_API_URL, NEXTAUTH_URL, NEXTAUTH_SECRET, JWT_SECRET, NODE_ENV | NEXTAUTH_SECRET, JWT_SECRET |
| extension | None. The backend address is set in the build configuration file config.js. | None |

Each issuer loads its keys from environment variables or from the PEM files in its .keys folder. The web portal verifies session tokens, so its JWT_SECRET is equal to the one of the backend.

Secrets follow these rules:

- Environment files and .keys folders are excluded from version control, and env.example lists names only.

- Each issuer private key exists only in the container of that issuer, and the .keys folder is mounted read-only.

- Secret values are generated for each environment and are never reused between the demonstration and any other environment.

- A secret is rotated by changing the environment file and restarting the service. Rotating JWT_SECRET ends all active sessions.

- Logs and audit records contain no secrets (Section 4.6.5).

### 5.5.5 CI/CD

The pipeline for building, testing, and deploying NexusID has not been decided yet. Until it is, changes reach the main branch through a feature branch and a review by another member, as required by the Definition of Done (Table 4.2), and the author runs the automated tests before every merge. A deployment is built and started by hand on the Docker host. A Git tag is set at every sprint review, for example sprint-2, so that a known version can be restored.

### 5.5.6 Backup and Monitoring

**Backup:** A database backup is taken before every deployment and before every demonstration with docker compose exec -T postgres pg_dump -U <db_user> <db_name> > backup.sql. The environment files and the .keys folders are copied to an encrypted archive outside the repository after any change. The last five database backups are kept. A backup is restored with docker compose exec -T postgres psql -U <db_user> <db_name> < backup.sql on an empty database.

**Monitoring:** Monitoring is manual (Section 4.6.5). Before a demonstration and after every deployment the team checks these items.

- docker compose ps shows every service as healthy.

- https://localhost/health returns status ok.

- The rejected proofs and rejected revocation requests in the audit records are reviewed.

- The Nginx error log shows no upstream failures.

### 5.5.7 Rollback

- Stop the services with docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml down.

- Check out the Git tag of the last working version.

- If a database migration ran after that tag, drop the database, create it empty, and restore the backup taken before the deployment.

- Rebuild and start the services with docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml up -d --build.

- Repeat the checks of Section 5.5.6.

### 5.5.8 Deployment Diagram

Fig. 5.21 shows the container topology of the demonstration configuration: the published ports, the internal network, the volumes, and the connections between the containers. The nodes and external parties of the deployment are shown in Fig. 4.3.

Fig. 5.21: Container Topology of the Demonstration Configuration

Only nginx publishes ports. The web portal, the backend server, the four issuer services, and the database are reachable only inside the Docker network. Nginx forwards each path of Table 5.19 to its container. The backend server talks to the database through Prisma and to the push service and the mail server over the internet. The issuer services call the backend server only to send revocation requests. The database data lives in a named volume, and the issuer keys and the Nginx files are read-only mounts.

## 5.6 Chapter Summary

This chapter documented the implementation of the design of Chapter 4. It gave nine algorithms for proof generation and verification, nonce consumption, credential status, session expiry, QR challenge validation, device challenge authentication, issuer revocation, and API key rotation. It listed the external APIs and SDKs with their versions, specified the 51 REST routes by interface, presented the screens of the application, the extension, and the portal, and described the deployment of the system as Docker Compose services behind Nginx with TLS 1.3. Chapter 6 tests the implemented system against the requirements of Chapter 3.

# Chapter 6: Testing, Evaluation and Conclusion

This chapter defines how NexusID is tested against its requirements. It contains the unit, functional, business rules, integration, and non-functional test cases, the test summary and defect log, the requirements traceability matrix, and the conclusion. The test cases in this chapter are planned. They may change as the implementation develops. The Actual Result and Result columns will be filled in when each test is executed.

Each test case has a unique ID that stays the same in the traceability matrix (Section 6.7): UT for unit tests, FT for functional tests, BRT for business rules tests, IT for integration tests, NFT for non-functional tests, and DEF for defects. Test tables carry a Requirement column that names the FR, BR, UC, NFR, or design element that the test verifies. A test passes when the actual result equals the expected result. The test environment is described in Section 5.5.1, and the sample test data is listed in the appendices.

## 6.1 Unit Testing

Unit tests check single functions, classes, and validators. The backend and the shared SD-JWT package are tested with Jest. Each algorithm of Section 5.1 has at least one test, and the tests use valid, invalid, and boundary inputs. The unit test cases are UT-001 to UT-042.

**Table 6.1: Unit Test Cases**

| No. | Test Case or Script | Requirement | Input Attribute and Value | Expected Result | Actual Result | Result |
| --- | --- | --- | --- | --- | --- | --- |
| UT-001 | Select a valid credential for the requested condition (ALG-001) | FR-025 | Wallet with one Valid credential carrying AGE_OVER_18. p = AGE_OVER_18, valid session ID and nonce. | A proof is returned. The credential is selected. No network call is made. |  |  |
| UT-002 | Proof discloses only the requested claim (ALG-001) | FR-026, NFR-010 | Credential with conditions AGE_OVER_18 and AGE_OVER_21. p = AGE_OVER_18. | The presentation holds one disclosure, AGE_OVER_18. AGE_OVER_21 and every raw value are absent. |  |  |
| UT-003 | Proof carries session binding and digest (ALG-001) | FR-026, NFR-011, NFR-012, NFR-015 | Session S1, nonce N1, time T. | The key binding payload has nonce N1, aud S1, iat T, and sd_hash equal to the SHA-256 of the presentation including its trailing “~”. The signature verifies with the device public key. |  |  |
| UT-004 | Refuse an expired or revoked credential (ALG-001) | FR-016, FR-025 | Two runs: a credential with expires_at before now, and a credential with revoked_at set. | Both runs return FAIL. NO_VALID_CREDENTIAL is reported for the session. No proof is produced. |  |  |
| UT-005 | Skip an altered stored credential (ALG-001) | FR-012, FR-025 | One byte of the stored issuer JWT is changed. | The signature check fails, the credential is not used, FAIL is returned, and an error is logged. |  |  |
| UT-006 | Accept a proof that passes every check (ALG-002) | FR-044 | Session PENDING, proof from ALG-001 for the session, proof age 5 s. | Outcome VERIFIED. One outcome is stored with the proof hash and issuer. The session is CLOSED. No claim value is stored. |  |  |
| UT-007 | Reject an invalid device signature (ALG-002) | FR-044, NFR-015 | One byte of the key binding JWT is changed. | FAILED with INVALID_SIGNATURE. The session is CLOSED. |  |  |
| UT-008 | Reject an invalid issuer signature or an unregistered issuer (ALG-002) | FR-004, FR-044, BR-003 | Three runs: issuer JWT altered, issuer not in the registry, issuer entry inactive. | Each run gives FAILED with INVALID_SIGNATURE. |  |  |
| UT-009 | Reject a disclosure that is not the requested condition (ALG-002) | FR-044, BR-021 | Session predicate AGE_OVER_21, proof discloses AGE_OVER_18. | FAILED with NO_VALID_CREDENTIAL. |  |  |
| UT-010 | Reject a proof bound to another session (ALG-002) | FR-044, NFR-011 | Two runs: proof with the aud of session S2 submitted for S1, and proof with a wrong nonce. | Each run gives FAILED with REPLAY. |  |  |
| UT-011 | Proof age limit (ALG-002) | FR-044, NFR-012, BR-022 | Two runs: now − iat = 60 s and now − iat = 61 s. | 60 s is accepted. 61 s gives FAILED with PROOF_TOO_OLD. |  |  |
| UT-012 | Reject an expired credential (ALG-002) | FR-016, FR-044 | Two runs: jwt.exp equal to now, and jwt.exp earlier than now. | Each run gives FAILED with CREDENTIAL_EXPIRED. |  |  |
| UT-013 | Reject a revoked credential or device key (ALG-002) | FR-044, NFR-013 | Two runs: credential ID in the revocation registry, and device ID in the registry. | Each run gives FAILED with REVOKED. |  |  |
| UT-014 | Reject an unknown session or another device (ALG-002) | FR-044 | Unknown session ID, and a session routed to another device. | ERROR SESSION_NOT_FOUND. No outcome is recorded. |  |  |
| UT-015 | Reject a repeated submission (ALG-002) | FR-045, NFR-011 | The same proof is submitted twice for one session. | The second call returns ERROR SESSION_NOT_OPEN. One outcome exists. A warning is logged. |  |  |
| UT-016 | Consume the nonce once (ALG-003) | FR-043, FR-044 | Session PENDING with nonce_used_at empty. Two calls in a row. | The first returns true, sets nonce_used_at, and sets the status to VERIFYING. The second returns false and changes nothing. |  |  |
| UT-017 | One winner among concurrent calls (ALG-003) | FR-044, NFR-011 | Ten simultaneous calls for the same session on the test database. | Exactly one call returns true and nine return false. |  |  |
| UT-018 | Status of a current credential (ALG-004) | FR-010 | revoked_at empty, expires_at 30 days ahead. | VALID. |  |  |
| UT-019 | Expiry boundary and precedence of Revoked (ALG-004) | FR-010, FR-016, FR-018 | Three runs: now equal to expires_at, now one second before expires_at, revoked_at set and expiry passed. | EXPIRED, VALID, and REVOKED. |  |  |
| UT-020 | Refresh the wallet without a connection (ALG-004) | FR-018 | Two runs: online = false, and online = true with a failing backend request. | Local data is used and no error is shown. A revocation appears after the next successful refresh. |  |  |
| UT-021 | Close only expired open sessions (ALG-005) | FR-024, BR-022 | Sessions: CREATED expired, PENDING expired, PENDING current, CLOSED expired, VERIFYING expired. | Only the two expired CREATED and PENDING sessions get an EXPIRED outcome and the status CLOSED. The others are unchanged. |  |  |
| UT-022 | History entry only for routed sessions (ALG-005) | FR-024, FR-028 | One expired session with device_id and one without. | A history entry is created for the first session only. |  |  |
| UT-023 | Accept a valid QR code (ALG-006) | FR-031, BR-002 | Unused code, matching purpose, 100 s old. | The record is returned and used_at is set. |  |  |
| UT-024 | Reject a used or expired QR code (ALG-006) | BR-002, BR-022 | Two runs: the same code a second time, and a code aged 121 s. | ERROR CODE_USED and ERROR CODE_EXPIRED. |  |  |
| UT-025 | Reject an unknown code or the wrong purpose (ALG-006) | BR-002 | A random value, and a PAIRING code presented as PORTAL_SIGNIN. | ERROR INVALID_CODE in both runs. A warning is logged. |  |  |
| UT-026 | Authenticate a valid device (ALG-007) | FR-036, BR-016 | Challenge signed with the device key, active device, at least one active pairing. | AUTH_OK with the End User ID and device ID. |  |  |
| UT-027 | Reject an invalid signature or an unknown device (ALG-007) | FR-036 | A signature over another value, and an unknown device ID. | ERROR INVALID_SIGNATURE and ERROR UNKNOWN_DEVICE. |  |  |
| UT-028 | Reject a revoked device (ALG-007) | FR-037, BR-007 | Device key in the revocation registry. | ERROR DEVICE_REVOKED. |  |  |
| UT-029 | Reject an unpaired device on the portal (ALG-007) | FR-036 | Purpose PORTAL_SIGNIN, device with no active pairing. | ERROR NOT_PAIRED. |  |  |
| UT-030 | Accept a valid issuer revocation (ALG-008) | FR-017, BR-019 | Body naming credential C1, signed by the issuer of C1. | ACCEPTED. An entry with source ISSUER_REQUEST is added. A notice is sent to the device. |  |  |
| UT-031 | Reject an invalid signature or an unknown issuer (ALG-008) | FR-017, BR-003 | Body signed with another key, and an issuer code that is not in the registry. | ERROR INVALID_SIGNATURE and ERROR UNKNOWN_ISSUER. Both are audited and no entry is added. |  |  |
| UT-032 | Reject a revocation from another issuer (ALG-008) | FR-017, BR-019 | Valid signature of issuer B for a credential signed by issuer A. | ERROR NOT_ISSUED_BY_SENDER. No entry is added. |  |  |
| UT-033 | Repeat a revocation (ALG-008) | FR-017 | The same valid request twice. | Both calls return ACCEPTED. One entry exists. One notice is sent. |  |  |
| UT-034 | Rotate an API key (ALG-009) | FR-040, BR-009 | Service Provider with active key K1. | New key K2 is returned once. K1 has revoked_at set. K2 is the only active key. |  |  |
| UT-035 | Store only the hash of an API key (ALG-009) | FR-040, NFR-018 | Inspect api_keys after generating a key. | key_hash is the SHA-256 of the key. The key itself is absent. The prefix equals the first 8 characters. |  |  |
| UT-036 | Accept a correctly formatted email address | FR-001 | Email: [abc@gmail.com](mailto:abc@gmail.com) | Accepted and stored in lowercase. |  |  |
| UT-037 | Reject an incorrectly formatted email address | FR-001 | Email: abc.gmail.com | Rejected with an inline error that names the field. |  |  |
| UT-038 | Password length boundary | FR-001, FR-039 | Two runs: 7 characters and 8 characters. | 7 characters are rejected and 8 characters are accepted. |  |  |
| UT-039 | Reject a predicate outside the catalog | FR-005, BR-021 | predicate_code AGE_OVER_25, then each of the nine catalog codes. | AGE_OVER_25 is rejected and the nine catalog codes are accepted. |  |  |
| UT-040 | Hash a password with bcrypt | FR-001, NFR-018 | Password “Passw0rd!”. | The hash differs from the password. Comparison returns true for the password and false for another value. The cost factor is 12. |  |  |
| UT-041 | Encrypt and decrypt a stored credential | FR-012, NFR-016 | Credential string C. | The stored blob does not contain C in plain form. Decryption returns C. A wrong key fails. |  |  |
| UT-042 | Validate a public key | FR-002 | A valid RSA public key in PEM form, and a text that is not a PEM. | The first is accepted and the second is rejected. |  |  |

## 6.2 Functional Testing

Functional tests check each module against its functional requirements and use cases after unit testing. Every functional requirement has at least one test, and negative cases are added where the acceptance criteria require them. The tests are run through the screens of the application, the extension, and the portal, and through the REST API of Section 5.3. The functional test cases are FT-001 to FT-053.

***Table 6.2: Functional Test Cases***

| No. | Test Case or Script | Requirement | Input Attribute and Value | Expected Result | Actual Result | Result |
| --- | --- | --- | --- | --- | --- | --- |
| FT-001 | Register an End User | FR-001, UC-001 | Name, unused email, password of 8 or more characters. | The account is created, the End User is logged in, and the password is stored only as a salted hash. |  |  |
| FT-002 | Register with an existing email | FR-001, BR-001 | An email address that is already registered. | Rejected with a message that the email address is already registered. |  |  |
| FT-003 | Register with missing or invalid fields | FR-001 | Empty name, email without “@”, password of 7 characters. | An inline message for each invalid field. No account is created. |  |  |
| FT-004 | Generate the device key pair | FR-002, BR-017 | Complete registration on a physical Android device. | The backend holds a public key linked to the account. The private key cannot be exported. Signing succeeds only through Android Keystore. The key is sent over HTTPS. |  |  |
| FT-005 | Pair the phone with the extension | FR-003, UC-002 | The extension shows a QR code and the phone scans it within 120 s. | The pairing is recorded and confirmed on the extension and on the phone. Later requests from that browser reach only this phone. |  |  |
| FT-006 | Pair with an expired or used code | FR-003, BR-002 | Scan a code after 120 s. Scan a code a second time. | Both are rejected and a new code can be requested. |  |  |
| FT-007 | Read the issuer registry | FR-004 | Request the registry entry of each of the four categories. Add a test issuer entry through configuration. | The endpoint and public key are returned for each category. The test issuer works without a code change. A credential signed by an unregistered key is rejected. |  |  |
| FT-008 | Enforce the predicate claim catalog | FR-005, BR-021 | Use each of the nine catalog entries, then AGE_OVER_25. | The nine entries are accepted. AGE_OVER_25 is rejected at issuance, at requirement configuration, and at proof generation. |  |  |
| FT-009 | Submit an attribute to the issuer | FR-006, UC-003 | Valid values for the National Identity category. | The application looks up the issuer in the registry and sends the values directly over HTTPS. The backend receives no attribute value. |  |  |
| FT-010 | Submit invalid values and meet an issuer rejection | FR-006 | A missing field, and values that the issuer rejects. | An inline message before submission. The issuer’s reason is shown for the rejection. No credential is stored. |  |  |
| FT-011 | Store an issued credential | FR-007 | The issuer returns a credential signed by a registered key. | The credential is stored encrypted with its credential ID, expiry, and predicate claims, and issuance is confirmed. The backend holds the credential ID, issuer, category, expiry, and device, and no attribute value. |  |  |
| FT-012 | Discard an untrusted credential | FR-007, BR-003 | A credential signed by a key that is not in the registry, and a credential with an altered signature. | Both are discarded and the End User is told that issuance failed. |  |  |
| FT-013 | Upload national identity information | FR-008, BR-011 | Upload identity information, then open it. | It is stored encrypted and is never sent to the backend. It is sent only to the issuer at submission. Viewing it needs authentication. |  |  |
| FT-014 | Edit profile information | FR-009 | Change a field that no credential depends on. Change an attribute that underlies a credential. Enter an invalid value. | The first change is saved at once. The second starts the invalidation of FT-018. The invalid value is rejected inline. |  |  |
| FT-015 | View stored credentials | FR-010 | Open the wallet after authentication with a Valid, an Expired, and a Revoked credential. | All are listed with category, issuer, status as color and text, and expiry date. |  |  |
| FT-016 | Add, update, and delete a credential | FR-011, BR-012 | Add a credential, update one, and delete one with confirmation. | Adding follows FT-009 and FT-011. Updating follows FT-018 and FT-019. A deleted credential is removed from the device and its revocation entry remains. |  |  |
| FT-017 | Protect stored credentials | FR-012, NFR-016 | Inspect the application storage. Change one byte of a stored credential. | The data is unreadable in plain form. The key cannot be exported. The altered credential fails verification and is not used. |  |  |
| FT-018 | Invalidate a credential on an attribute update | FR-013, BR-006 | Update the attribute behind a Valid credential. | The old credential shows Revoked and its ID is in the revocation registry. A request that would use it is refused. |  |  |
| FT-019 | Re-issue after invalidation | FR-014, BR-013 | Update an attribute. Then let the issuer reject a second update. | The request goes to the issuer of that category and the new credential is stored. On rejection the End User is informed and the old credential stays invalidated. |  |  |
| FT-020 | Require in-app authentication | FR-015, BR-020 | Open the wallet and approve a request with a correct fingerprint, a wrong fingerprint, and a cancelled prompt. | The correct fingerprint gives access and approval. A wrong or cancelled prompt denies access and does not approve the request. |  |  |
| FT-021 | Refuse an expired credential | FR-016, BR-018 | A credential whose expiry is in the past. | It is shown as Expired and proof generation does not use it. |  |  |
| FT-022 | Process an issuer revocation request | FR-017, BR-019 | A valid signed request, a request with an invalid signature, and a request from an issuer that did not sign the credential. | The valid request adds the ID to the registry. The others are rejected and logged. A revocation cannot be reversed. |  |  |
| FT-023 | Show and notify a revoked credential | FR-018 | The issuer revokes a credential. Repeat with the phone offline. | The End User is notified and the notice names the credential. The wallet shows Revoked in color and text. Offline, the wallet shows Revoked at the next opening. Proof generation refuses the credential. |  |  |
| FT-024 | Deliver the verification notification | FR-019, ERR-005 | Relay a valid request. Repeat with the push service unavailable. | The notification reaches the paired device only and opens the request screen. With the push service unavailable, the pending request appears at the next opening of the application. |  |  |
| FT-025 | Show the request summary | FR-020, NFR-005 | Open a request for AGE_OVER_18 from the Service Provider “Shop A”. | The screen shows “Shop A”, the registered name and not text from the page, and “Age over 18” in plain language. No cryptographic term appears. Approve and Decline are on the same screen. |  |  |
| FT-026 | Approve or decline before any disclosure | FR-021, BR-004 | Approve with authentication. Decline. | No proof is generated or sent before approval and authentication. Declining sends only the status. The choice is final for that request. |  |  |
| FT-027 | Start proof generation on approval | FR-022 | Approve a request. Leave another request unanswered. | Approval starts generation with no further input. Generation never starts without approval. |  |  |
| FT-028 | Notify the platform of a decline | FR-023 | Decline a request. | The outcome Declined is recorded and the Service Provider backend can retrieve it. The request disappears from the End User’s pending requests. A history entry is created. |  |  |
| FT-029 | Expire an unanswered request | FR-024, BR-022 | Do not answer for 120 s from session creation, then try to approve. | The outcome Expired is recorded and can be retrieved. Approval is no longer possible. The history shows Expired. |  |  |
| FT-030 | Check the requested condition against the wallet | FR-025 | A wallet with a valid matching credential, and a wallet without one. | The match is selected with no network call. Without a match, proof generation stops, the End User is told, and a failed outcome is recorded for the session. |  |  |
| FT-031 | Generate the selective disclosure proof | FR-026, BR-005, BR-014 | Approve a request for AGE_OVER_18. | The proof holds only the requested claim, the credential ID, the session ID, the nonce, and the timestamp. Its signature verifies with the device public key. An altered proof is invalid. Nothing is sent during generation. |  |  |
| FT-032 | Submit the proof | FR-027 | Approve with the network on. Approve with the backend unreachable. | The proof is sent only after approval, with the session ID and no attribute value, over HTTPS. When the backend is unreachable the End User is told and can retry within the response window. |  |  |
| FT-033 | View verification history | FR-028, BR-023 | Open the history on the phone and on the portal after three verifications. | Both show the same entries, newest first, with no claim value. |  |  |
| FT-034 | Show request details | FR-029 | Open an approved and verified entry, a declined entry, and an expired entry. | Each entry shows the platform, the condition, the date and time, and the outcome, and the outcome matches the recorded outcome. |  |  |
| FT-035 | Delete history | FR-030, BR-023 | Delete one entry. Clear all entries with confirmation. | The entries disappear on both clients. The Service Provider log and the audit records are unchanged. |  |  |
| FT-036 | Generate the pairing QR code | FR-031, BR-002 | Open the extension popup twice. | Each code is unique and single-use. A code expires after 120 s. A new code can be requested at any time. |  |  |
| FT-037 | Detect and relay a request | FR-032 | A page with the integration snippet and a valid session. Pages with an unknown, an expired, and a mismatched session. A page without a request. | The valid request is detected without action and relayed. The backend validates the session ID and nonce. Invalid requests are rejected and nothing is sent to the End User. The page without a request is ignored. |  |  |
| FT-038 | Show the in-browser notification | FR-033 | Relay a request. | A browser notification appears and states that the request is waiting on the mobile application. |  |  |
| FT-039 | Show the result in the browser | FR-034 | Complete verifications that end Verified, Failed, Declined, and Expired. | The extension shows the result, and it matches the recorded outcome. |  |  |
| FT-040 | Select a role | FR-035 | Open the portal login. | Both roles are offered. Each leads to its own sign-in method and dashboard. |  |  |
| FT-041 | Sign in to the portal by QR code | FR-036, BR-016, UC-013 | Scan with a paired phone, with an unpaired phone, reuse a code, and wait 121 s. | The paired phone opens the End User dashboard and no password is asked. The other attempts are refused. A code is single-use and expires. |  |  |
| FT-042 | Recover the account | FR-037, BR-007, BR-024, UC-007 | Correct email and password with successful issuer re-verification. Repeat with a failed re-verification. | The previous device key is in the revocation registry and proofs from the old phone are flagged revoked. A single-use QR code registers the new device key. New credentials are issued and the End User is told that recovery is complete. A failed re-verification denies recovery and leaves the account unchanged. |  |  |
| FT-043 | Show the End User dashboard | FR-038 | Open the dashboard, then revoke one pairing. | Platforms, pairings, and history are listed. After the revocation, requests from that browser no longer reach the device. |  |  |
| FT-044 | Register a Service Provider | FR-039, BR-008 | Valid platform name, email, and password. A registered email. Invalid fields. | The account is created, the Service Provider is logged in, and the password is hashed. A registered email is rejected. Invalid fields get inline errors. |  |  |
| FT-045 | Generate and rotate an API key | FR-040, BR-009 | Generate a key, rotate it, and call with the old key. | The key is shown once and stored as a hash. Rotation invalidates the old key at once. A request with the old or an invalid key is rejected. |  |  |
| FT-046 | Configure verification requirements | FR-041, BR-021 | Select AGE_OVER_18 and ENROLLED_CURRENT. Try to save an entry outside the catalog. | Only catalog entries can be selected. The saved configuration applies to later sessions. |  |  |
| FT-047 | Show the Service Provider dashboard | FR-042 | Open the dashboard after five verifications. | The log lists time, session ID, condition, and outcome. Nothing identifies the End User. The integration snippet is displayed and can be copied. |  |  |
| FT-048 | Create a verification session | FR-043, BR-005 | A valid key and a configured predicate. An invalid key. A predicate that is not configured. 100 sessions. | A session ID and a nonce are returned and the session expires after 120 s. The invalid key and the unconfigured predicate are rejected. All 100 nonces are unique. |  |  |
| FT-049 | Verify a proof at the backend | FR-044 | Submit a proof that passes every check. | The outcome is Verified and the backend stores no claim value. Each failing check is tested in UT-006 to UT-015. |  |  |
| FT-050 | Retrieve the outcome | FR-045, BR-015 | A Service Provider reads the outcome with its key, reads a session of another provider, and uses an invalid key. The extension polls. | One outcome exists per session, in the log and in the history. The own session is returned. The other provider’s session and the invalid key are rejected. The extension receives the outcome. No claim value appears. |  |  |
| FT-051 | Reject a replayed proof | FR-044, NFR-011 | Submit the same proof twice. | The second submission is rejected and one outcome remains. |  |  |
| FT-052 | Reject a proof after a decline | FR-021, FR-045 | Decline a request, then submit a proof for the session. | The proof is rejected and the outcome stays Declined. |  |  |
| FT-053 | Reject a rotated API key | FR-040, FR-043 | Create a session with a key that rotation replaced. | Rejected with an invalid key error. No session is created. |  |  |

## 6.3 Business Rules Testing

The business rules are tested with decision tables. For each rule that depends on several conditions, the conditions and actions are listed, every combination that matters is written as a rule column, and columns whose remaining conditions make no difference are combined (shown as “-”). Each rule column then gets one test case. Rules that depend on one condition get a single test case. Y means the condition is true and N means it is false. The business rule test cases are BRT-001 to BRT-040 and cover BR-001 to BR-024.

***Table 6.3: Decision Table for Proof Acceptance (BR-003, BR-005, BR-006, BR-015, BR-018, BR-022)***

| Condition or Action | R1 | R2 | R3 | R4 | R5 | R6 | R7 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1: Device signature valid | Y | N | Y | Y | Y | Y | Y |
| C2: Issuer registered and issuer signature valid | Y | - | N | Y | Y | Y | Y |
| C3: Session and nonce match, nonce unused | Y | - | - | N | Y | Y | Y |
| C4: Proof age at most 60 s | Y | - | - | - | N | Y | Y |
| C5: Credential not expired | Y | - | - | - | - | N | Y |
| C6: Credential and device key not revoked | Y | - | - | - | - | - | N |
| A1: Accept, outcome VERIFIED | X |  |  |  |  |  |  |
| A2: Reject, INVALID_SIGNATURE |  | X | X |  |  |  |  |
| A3: Reject, REPLAY |  |  |  | X |  |  |  |
| A4: Reject, PROOF_TOO_OLD |  |  |  |  | X |  |  |
| A5: Reject, CREDENTIAL_EXPIRED |  |  |  |  |  | X |  |
| A6: Reject, REVOKED |  |  |  |  |  |  | X |

***Table 6.4: Decision Table for Credential Use on the Phone (BR-006, BR-018, BR-020, BR-021)***

| Condition or Action | R1 | R2 | R3 | R4 | R5 |
| --- | --- | --- | --- | --- | --- |
| C1: In-app authentication succeeds | Y | N | Y | Y | Y |
| C2: A credential carries the requested condition | Y | - | N | Y | Y |
| C3: The credential is not revoked | Y | - | - | N | Y |
| C4: The credential is not expired | Y | - | - | - | N |
| A1: Generate the proof | X |  |  |  |  |
| A2: Deny access, no proof |  | X |  |  |  |
| A3: Stop and report NO_VALID_CREDENTIAL |  |  | X | X | X |

***Table 6.5: Decision Table for QR Code Acceptance (BR-002, BR-022)***

| Condition or Action | R1 | R2 | R3 | R4 |
| --- | --- | --- | --- | --- |
| C1: The code exists with the expected purpose | Y | N | Y | Y |
| C2: The code has not been used | Y | - | N | Y |
| C3: The code is within 120 s | Y | - | - | N |
| A1: Accept the code | X |  |  |  |
| A2: Reject, INVALID_CODE |  | X |  |  |
| A3: Reject, CODE_USED |  |  | X |  |
| A4: Reject, CODE_EXPIRED |  |  |  | X |

***Table 6.6: Decision Table for Session Creation (BR-005, BR-009, BR-021)***

| Condition or Action | R1 | R2 | R3 | R4 |
| --- | --- | --- | --- | --- |
| C1: API key valid and not rotated | Y | N | Y | Y |
| C2: Predicate is in the catalog | Y | - | N | Y |
| C3: Predicate is configured by the Service Provider | Y | - | - | N |
| A1: Create the session, return session ID and nonce | X |  |  |  |
| A2: Reject, invalid key |  | X |  |  |
| A3: Reject, predicate not in the catalog |  |  | X |  |
| A4: Reject, predicate not configured |  |  |  | X |

***Table 6.7: Decision Table for Issuer Revocation (BR-003, BR-019)***

| Condition or Action | R1 | R2 | R3 | R4 |
| --- | --- | --- | --- | --- |
| C1: Issuer registered and active | Y | N | Y | Y |
| C2: Signature valid | Y | - | N | Y |
| C3: The issuer signed the named credential | Y | - | - | N |
| A1: Add the credential to the revocation registry | X |  |  |  |
| A2: Reject, UNKNOWN_ISSUER |  | X |  |  |
| A3: Reject, INVALID_SIGNATURE |  |  | X |  |
| A4: Reject, NOT_ISSUED_BY_SENDER |  |  |  | X |

***Table 6.8: Decision Table for Account Recovery (BR-007, BR-024)***

| Condition or Action | R1 | R2 | R3 |
| --- | --- | --- | --- |
| C1: Registration email and password correct | Y | N | Y |
| C2: Issuer re-verification confirmed | Y | - | N |
| A1: Continue and revoke the previous device key | X |  |  |
| A2: Deny, incorrect email or password |  | X |  |
| A3: Deny, account unchanged |  |  | X |

***Table 6.9: Business Rules Test Cases***

| BR Test ID | Related BR | Conditions | Expected Action | Actual Action | Result |
| --- | --- | --- | --- | --- | --- |
| BRT-001 | BR-003, BR-005, BR-006, BR-018, BR-022 | Table 6.3, R1: every condition is true. | Accept the proof and record the outcome VERIFIED. |  |  |
| BRT-002 | BR-015 | Table 6.3, R2: the device signature is invalid. | Reject with INVALID_SIGNATURE and record a FAILED outcome. |  |  |
| BRT-003 | BR-003 | Table 6.3, R3: the issuer is not registered or its signature is invalid. | Reject with INVALID_SIGNATURE and record a FAILED outcome. |  |  |
| BRT-004 | BR-005 | Table 6.3, R4: the nonce was already used, or the session ID does not match. Run both. | Reject with REPLAY and record a FAILED outcome. |  |  |
| BRT-005 | BR-022 | Table 6.3, R5: the proof is 61 s old. | Reject with PROOF_TOO_OLD. |  |  |
| BRT-006 | BR-018 | Table 6.3, R6: the credential has expired. | Reject with CREDENTIAL_EXPIRED. |  |  |
| BRT-007 | BR-006, BR-007 | Table 6.3, R7: the credential ID is revoked, or the device key is revoked. Run both. | Reject with REVOKED. |  |  |
| BRT-008 | BR-006, BR-018, BR-020, BR-021 | Table 6.4, R1: authentication succeeds and a Valid credential carries the condition. | Generate the proof. |  |  |
| BRT-009 | BR-020 | Table 6.4, R2: authentication fails. | Deny access and generate no proof. |  |  |
| BRT-010 | BR-021 | Table 6.4, R3: no credential carries the requested condition. | Stop, report NO_VALID_CREDENTIAL, and generate no proof. |  |  |
| BRT-011 | BR-006 | Table 6.4, R4: the only matching credential is revoked. | Stop, report NO_VALID_CREDENTIAL, and generate no proof. |  |  |
| BRT-012 | BR-018 | Table 6.4, R5: the only matching credential is expired. | Stop, report NO_VALID_CREDENTIAL, and generate no proof. |  |  |
| BRT-013 | BR-002 | Table 6.5, R1: an unused code of the right purpose, 100 s old. | Accept the code. |  |  |
| BRT-014 | BR-002 | Table 6.5, R2: an unknown value, and a code of another purpose. | Reject with INVALID_CODE. |  |  |
| BRT-015 | BR-002 | Table 6.5, R3: a code that was already used. | Reject with CODE_USED. |  |  |
| BRT-016 | BR-002, BR-022 | Table 6.5, R4: a code aged 121 s. | Reject with CODE_EXPIRED. |  |  |
| BRT-017 | BR-005, BR-021 | Table 6.6, R1: a valid key and a configured catalog predicate. | Create the session and return a session ID and a unique nonce. |  |  |
| BRT-018 | BR-009 | Table 6.6, R2: an invalid key, and a key replaced by rotation. | Reject with an invalid key error. |  |  |
| BRT-019 | BR-021 | Table 6.6, R3: a predicate that is not in the catalog. | Reject, predicate not in the catalog. |  |  |
| BRT-020 | BR-021 | Table 6.6, R4: a catalog predicate that this Service Provider has not configured. | Reject, predicate not configured. |  |  |
| BRT-021 | BR-003, BR-019 | Table 6.7, R1: a registered issuer sends a valid signed request for a credential it signed. | Add the credential ID to the revocation registry. |  |  |
| BRT-022 | BR-003 | Table 6.7, R2: the issuer is not registered or is inactive. | Reject with UNKNOWN_ISSUER and audit the rejection. |  |  |
| BRT-023 | BR-019 | Table 6.7, R3: the signature is invalid. | Reject with INVALID_SIGNATURE and audit the rejection. |  |  |
| BRT-024 | BR-019 | Table 6.7, R4: the issuer did not sign the named credential. | Reject with NOT_ISSUED_BY_SENDER and audit the rejection. |  |  |
| BRT-025 | BR-007, BR-024 | Table 6.8, R1: correct email and password and confirmed re-verification. | Continue the recovery and add the previous device key to the revocation registry. |  |  |
| BRT-026 | BR-024 | Table 6.8, R2: a wrong password. | Deny recovery. The account and the device key are unchanged. |  |  |
| BRT-027 | BR-024 | Table 6.8, R3: correct email and password but the issuer cannot confirm the identity. | Deny recovery. The account stays unchanged. |  |  |
| BRT-028 | BR-001 | Register an End User with an email that exists, then with the same address in another letter case. | Both are rejected and one account exists. |  |  |
| BRT-029 | BR-004 | A request is shown. Run once with a decline and once with no answer for 120 s. | No proof is generated or sent in either run. The outcomes are Declined and Expired. |  |  |
| BRT-030 | BR-008 | Register a Service Provider with an email that exists, then in another letter case. | Both are rejected and one account exists. |  |  |
| BRT-031 | BR-010 | Submit National Identity values. Capture the traffic of the application. | The values reach only the national identity issuer. The other issuers and the backend receive none. |  |  |
| BRT-032 | BR-011 | Upload national identity information. | It is stored only in encrypted form on the device and no request to the backend carries it. |  |  |
| BRT-033 | BR-012 | Delete a credential that has a revocation entry. | The credential leaves the device and the revocation entry remains. |  |  |
| BRT-034 | BR-013 | Update the attribute of an Education credential. | The re-issuance request goes to the education issuer only. |  |  |
| BRT-035 | BR-014 | Switch the network off after approving a request. | The proof is generated on the device. Only the sending fails, with a message and a retry. |  |  |
| BRT-036 | BR-015 | Run 20 verifications, then inspect the database and the logs. | Only the outcome, the condition name, the proof hash, and the issuer are stored. No claim value is present. |  |  |
| BRT-037 | BR-016 | Sign in to the portal with an invalid signature, then with a valid one. | The first is refused and the second opens the dashboard. |  |  |
| BRT-038 | BR-017 | Try to export the device private key through the application and through the Android Keystore API. | The export fails and no function returns the key. |  |  |
| BRT-039 | BR-018 | Issue a credential and read its expiry. Set the time 366 days later. | The credential carries a unique ID and an expiry 365 days after issue. After 366 days it is Expired and not used. |  |  |
| BRT-040 | BR-023 | Delete one history entry and then clear the history. | The End User’s records disappear on both clients. The Service Provider log and the audit records still hold the sessions. |  |  |

## 6.4 Integration Testing

Integration tests check that the components work together: the mobile application, the extension, the portal, the backend server, the issuer services, the database, and the external services. They check the data that flows between components, the interface contracts, and the behavior when a part fails. The unit tests of Section 6.1 are passed before these tests are run. The integration test cases are IT-001 to IT-016.

***Table 6.10: Integration Test Cases***

| No. | Integrated Components | Test Scenario | Expected Result | Actual Result | Result |
| --- | --- | --- | --- | --- | --- |
| IT-001 | Mobile application, issuer registry, issuer service, local database, backend metadata API (UC-003) | Issue a credential for each of the four categories. | The application takes the issuer from the registry and sends the values directly to it. The credential is checked, stored encrypted, and its metadata is registered. The backend holds no attribute value. |  |  |
| IT-002 | Mobile application and issuer service (UC-003) | The issuer rejects the submitted values. | The reason is shown. No credential is stored and nothing is registered with the backend. |  |  |
| IT-003 | Extension, backend, mobile application (UC-002) | Pair the phone with the extension through a QR code. | The pairing is recorded and the popup and the application confirm it. A request from that browser reaches only this phone. |  |  |
| IT-004 | Service Provider backend, session service, database (UC-014) | Create a session with an API key for a configured predicate, then for a predicate that is not configured. | The first returns a session ID and a nonce and stores the session. The second is rejected and nothing is stored. |  |  |
| IT-005 | Extension, backend, push service, mobile application (FR-019) | Relay a request and measure the delivery. Repeat with the push service unavailable. | The notification arrives on the paired phone. With the push service unavailable, the pending request appears at the next opening of the application. |  |  |
| IT-006 | Service Provider backend, website, extension, backend, push service, mobile application (UC-004, UC-014) | Run a full verification: create the session, present the request, relay it, approve with authentication, generate and send the proof, and read the outcome. | The outcome Verified is recorded once. The extension shows it. The Service Provider retrieves it with its key and grants access. The log and the history show the same entry. No claim value is stored. |  |  |
| IT-007 | Same components as IT-006 | The End User declines the request. | The outcome Declined is recorded, shown in the extension, and retrieved by the Service Provider. The history shows Declined. |  |  |
| IT-008 | Same components as IT-006 | Nobody answers for 120 s. | The outcome Expired is recorded, shown in the extension, and retrieved by the Service Provider. The history shows Expired. |  |  |
| IT-009 | Mobile application, backend, database | Submit the same proof twice. | The second submission is rejected. One outcome remains and the replay is logged. |  |  |
| IT-010 | Mobile application, backend revocation registry, issuer service (UC-005) | Update an attribute behind a credential. | The old credential is added to the registry and shows Revoked. A new credential is issued and stored. A proof from the old credential is rejected. |  |  |
| IT-011 | Issuer service, backend revocation API, push service, mobile application (UC-012) | The issuer sends a signed revocation request. | The registry is updated, the End User is notified, and the wallet shows Revoked. A later proof from that credential is rejected with REVOKED. |  |  |
| IT-012 | Portal, backend, mobile application (UC-013) | Sign in to the portal by QR code. | The phone signs the challenge and the portal opens the End User dashboard. A second use of the same code is refused. |  |  |
| IT-013 | Portal, issuer services, backend, new mobile application (UC-007) | Recover the account after device loss. | The previous device key is revoked, the new device key is registered through a single-use code, and new credentials are issued. A proof from the old phone is rejected with REVOKED. |  |  |
| IT-014 | Mobile application, portal, backend history API (UC-006) | Delete an entry on the phone and clear the history on the portal. | Both clients show the same entries after each change. The Service Provider log is unchanged. |  |  |
| IT-015 | Portal, backend, Service Provider backend (UC-008, UC-009) | Register a Service Provider, configure requirements, generate a key, rotate it, and create sessions with each key. | The new key creates sessions and the old key is rejected. The configured predicates are the only ones accepted. |  |  |
| IT-016 | Backend services and PostgreSQL (TXN-001) | Force a database error while an outcome is recorded. | No partial rows remain: the outcome, the history entry, and the session status change together or not at all. |  |  |

## 6.5 Non-Functional Testing

Non-functional tests verify every measurable non-functional requirement of Section 3.6 under the stated environment and workload. Timed tests run in the demonstration configuration of Table 5.16 on a supported Android device and, where stated, over a 4G connection. One test is added for the TLS requirement of CI-002. The non-functional test cases are NFT-001 to NFT-027.

***Table 6.11: Non-Functional Test Cases***

| NF Test ID | Related NFR | Method and Environment | Target | Observed Result | Status |
| --- | --- | --- | --- | --- | --- |
| NFT-001 | NFR-001 | Run 100 scripted verification cycles with a test Service Provider integration. Count internal failures from the logs. | At least 98% of cycles complete. |  |  |
| NFT-002 | NFR-002 | Force a failure in proof generation and another in proof transmission by stopping the backend. Measure the time to the error message on the phone. | The error message appears within 5 s of the failure. |  |  |
| NFT-003 | NFR-003 | Inject errors during issuance, proof generation, and proof transmission. Inspect the logs. | 100% of injected errors are logged with a timestamp and the stage. |  |  |
| NFT-004 | NFR-004 | Walkthrough of the request screen with at least 5 testers. Count the interactions to approve and to decline. | At most 2 interactions to approve and 1 to decline. |  |  |
| NFT-005 | NFR-005 | Inspect the request screen. Ask 5 testers what is being requested. | No cryptographic term on the screen, and at least 4 of 5 testers answer correctly. |  |  |
| NFT-006 | NFR-006 | Timed task with at least 3 testers: register as a Service Provider and save one requirement. | Within 10 minutes from account creation to the first saved requirement. |  |  |
| NFT-007 | NFR-007 | Relay 50 timed requests over 4G. Compare backend and device timestamps. | At least 95% of notifications arrive within 3 s. |  |  |
| NFT-008 | NFR-008 | Time 50 proof generations on the target device, from successful authentication to the signed proof. | At least 95% of generations take at most 2 s. |  |  |
| NFT-009 | NFR-009 | Time 50 end-to-end cycles over 4G with a test Service Provider integration, from approval to the recorded outcome. | At least 95% of cycles take at most 10 s. |  |  |
| NFT-010 | NFR-010 | After 20 test verifications, inspect the outcome responses, the database, and the logs. | 0 claim values in any of them. |  |  |
| NFT-011 | NFR-011 | Inspect 20 proofs for the nonce. Submit the same proof twice. | 100% of proofs contain the nonce and 100% of replayed proofs are rejected. |  |  |
| NFT-012 | NFR-012 | Inspect 20 proofs for the timestamp. Submit proofs aged 59 s and 61 s. | 100% of proofs contain a timestamp. The 59 s proof is accepted and the 61 s proof is rejected. |  |  |
| NFT-013 | NFR-013 | Revoke a credential and a device key. Submit a proof from each. | 100% of such proofs are rejected from the moment the entry is added. |  |  |
| NFT-014 | NFR-014 | Read the key attributes through the Android Keystore API on a test device and try to export the private key. | The key is not exportable and 0 extraction attempts succeed. |  |  |
| NFT-015 | NFR-015 | Change one byte in each part of a proof (issuer JWT, disclosure, key binding JWT) and verify each. | 100% of altered proofs fail verification. |  |  |
| NFT-016 | NFR-016 | Inspect the application storage on a test device after storing credentials. | 100% of stored credential records are unreadable without the Keystore-protected key. |  |  |
| NFT-017 | NFR-017 | Try to display credentials and to approve a request with failed and cancelled authentication. | 100% of attempts are denied. |  |  |
| NFT-018 | NFR-018 | Create test accounts and API keys, then inspect the database. | 0 plaintext passwords and 0 plaintext API keys. |  |  |
| NFT-019 | NFR-019 | Send a burst of 120 requests in one minute with one Service Provider API key. | The first 60 requests are accepted and the rest are rejected. |  |  |
| NFT-020 | NFR-020 | Send 20 timed issuer revocation requests. Measure the time to the notification on the phone. | At least 95% of notifications arrive within 10 s. |  |  |
| NFT-021 | NFR-021 | Add a test issuer entry to the registry, then issue and verify a credential from it. | 0 code changes. The credential is accepted after one registry entry. |  |  |
| NFT-022 | NFR-022 | Compare Section 5.3 with the route list of the backend server. | 100% of endpoints are listed with method, authentication, request, response, and errors. |  |  |
| NFT-023 | NFR-023 | Run the automated tests with a coverage report on the backend business logic modules. | At least 70% statement coverage. |  |  |
| NFT-024 | NFR-024 | Run the portal functional tests on Chrome, Firefox, and Edge at widths of 360, 768, and 1920 px. | 100% of tests pass on each browser and there is no horizontal scrolling at 360 px. |  |  |
| NFT-025 | NFR-025 | Run a scripted load test with 50 concurrent sessions and measure the times of NFR-007 and NFR-009. | The targets of NFR-007 and NFR-009 are still met. |  |  |
| NFT-026 | NFR-026 | Run a contrast checker on every screen of the application and the portal. | A contrast ratio of at least 4.5:1 on every screen. |  |  |
| NFT-027 | CI-002, CON-012 | Connect to Nginx with TLS 1.3, TLS 1.2, and plain HTTP using a TLS test client [9]. | TLS 1.3 is accepted. TLS 1.2 and older are refused. HTTP is redirected to HTTPS. |  |  |

## 6.6 Test Summary and Defect Log

Table 6.12 gives the number of planned test cases of each type. The executed, passed, failed, and blocked counts and the pass rate are filled in as the tests are run. Defects found during testing are recorded in Table 6.14 with a severity from Table 6.13. A defect has the status Open, Fixed, Verified, or Deferred. A deferred defect carries the reason in the last column.

***Table 6.12: Test Summary***

| Test Type | Planned | Executed | Passed | Failed | Blocked | Pass Rate |
| --- | --- | --- | --- | --- | --- | --- |
| Unit (UT-001 to UT-042) | 42 |  |  |  |  |  |
| Functional (FT-001 to FT-053) | 53 |  |  |  |  |  |
| Business rules (BRT-001 to BRT-040) | 40 |  |  |  |  |  |
| Integration (IT-001 to IT-016) | 16 |  |  |  |  |  |
| Non-functional (NFT-001 to NFT-027) | 27 |  |  |  |  |  |
| **Total** | **178** |  |  |  |  |  |

***Table 6.13: Defect Severity Levels***

| Severity | Meaning |
| --- | --- |
| Critical | A security guarantee is broken or the core verification flow cannot complete. |
| High | A High priority requirement fails and no workaround exists. |
| Medium | A Medium priority requirement fails, a non-functional target is missed, or a workaround exists for a High requirement. |
| Low | A cosmetic fault or a failure of a Low priority requirement. |

***Table 6.14: Defect Log***

| Defect ID | Description | Severity | Related Test | Status | Resolution or Rationale |
| --- | --- | --- | --- | --- | --- |
| DEF-001 |  |  |  |  |  |
| DEF-002 |  |  |  |  |  |
| DEF-003 |  |  |  |  |  |
| DEF-004 |  |  |  |  |  |

##  Requirements Traceability Matrix

Table 6.15 traces each of the 45 functional requirements from its source to its design element, its implementation component, and the test cases that verify it. Every requirement has design and test evidence. Business rules and non-functional requirements are traced through the Related BR and Related NFR columns of the test tables. The Verification Status column is filled in after the tests are run.

***Table 6.15: Requirements Traceability Matrix***

| Req ID | Source | Design Element | Implementation Component | Test Case ID | Verification Status |
| --- | --- | --- | --- | --- | --- |
| FR-001 | Proposal M1 FE-1 | ADR-009, SCR-001, CST-008 | CMP-001, CMP-013; API-017 | UT-036 to UT-038, UT-040; FT-001 to FT-003; BRT-028; NFT-018 |  |
| FR-002 | Proposal Section 8.1 | ADR-008, devices table | CMP-001, CMP-006, CMP-013; API-019 | UT-042; FT-004; BRT-038; NFT-014 |  |
| FR-003 | Proposal M1 FE-2, M7 FE-1 | ALG-006, pairings table, SCR-007, SCR-011 | CMP-001, CMP-009, CMP-014; API-023, API-025 | FT-005, FT-006; BRT-013 to BRT-016; IT-003 |  |
| FR-004 | Proposal Section 3.3 | ADR-002, ADR-004, issuers table | CMP-015; API-012, API-013 | UT-008; FT-007; IT-001; NFT-021 |  |
| FR-005 | Team design decision | ADR-003, predicate_claims table | CMP-015, CMP-026 | UT-039; FT-008 |  |
| FR-006 | Proposal M1 FE-3 | ADR-004, Fig. 4.6, SCR-004, SCR-005 | CMP-001, CMP-026; API-003 to API-009 | FT-009, FT-010; BRT-031; IT-001, IT-002 |  |
| FR-007 | Proposal M1 FE-3 | Fig. 4.6, credential_records table, SEC-003 | CMP-002, CMP-006, CMP-016; API-014 | FT-011, FT-012; IT-001; NFT-003 |  |
| FR-008 | Proposal M1 FE-4 | Local database (profile_attributes), SCR-005 | CMP-001, CMP-006 | FT-013; BRT-032 |  |
| FR-009 | Proposal M1 FE-5 | SCR-006, Fig. 4.11 | CMP-001, CMP-006 | FT-014 |  |
| FR-010 | Proposal M2 FE-1 | ALG-004, Fig. 4.11, SCR-002, SCR-003 | CMP-002, CMP-006 | UT-018, UT-019; FT-015 |  |
| FR-011 | Proposal M2 FE-2 | Fig. 4.11, SCR-003 | CMP-002 | FT-016; BRT-033 |  |
| FR-012 | Proposal M2 FE-3 | ADR-008, SEC-012, local database | CMP-006 | UT-005, UT-041; FT-017; NFT-016 |  |
| FR-013 | Proposal M2 FE-4 | ADR-006, Fig. 4.11, revocation_entries table | CMP-002, CMP-016, CMP-017; API-016 | FT-018; IT-010 |  |
| FR-014 | Proposal M2 FE-4 | Fig. 4.6, SCR-005 | CMP-002, CMP-026; API-003 to API-009 | FT-019; BRT-034; IT-010 |  |
| FR-015 | Proposal Section 8.2 | ADR-008, SEC-004 | CMP-006 | FT-020; BRT-009; NFT-017 |  |
| FR-016 | Team design decision | ALG-004, Fig. 4.11 | CMP-002 | UT-004, UT-012, UT-019; FT-021; BRT-012, BRT-039 |  |
| FR-017 | Team design decision (replaces LI-7) | ADR-006, ALG-008, Fig. 4.8, SEC-009 | CMP-017, CMP-026; API-041 | UT-030 to UT-033; FT-022; BRT-021 to BRT-024; IT-011 |  |
| FR-018 | Team design decision | ALG-004, Fig. 4.8, SCR-002 | CMP-002, CMP-017, CMP-022; API-015 | UT-019, UT-020; FT-023; IT-011; NFT-020 |  |
| FR-019 | Proposal M3 FE-1 | ADR-007, Fig. 4.7, IF-010 | CMP-003, CMP-022; API-032, API-034 | FT-024; IT-005, IT-006; NFT-007 |  |
| FR-020 | Proposal M3 FE-2 | SCR-008 | CMP-003; API-034 | FT-025; NFT-005 |  |
| FR-021 | Proposal M4 FE-1 | SCR-008, Fig. 4.10 | CMP-003 | FT-026, FT-052; BRT-029; NFT-004 |  |
| FR-022 | Proposal M4 FE-2 | Fig. 4.10, SCR-009 | CMP-003, CMP-004 | FT-027; IT-006 |  |
| FR-023 | Proposal M4 FE-3 | Fig. 4.7, Fig. 4.12 | CMP-003, CMP-021; API-036 | FT-028; IT-007 |  |
| FR-024 | Event-response analysis | ALG-005, Fig. 4.12, ERR-006 | CMP-019, CMP-021 | UT-021, UT-022; FT-029; IT-008 |  |
| FR-025 | Proposal M5 FE-1 | ALG-001, Fig. 4.10, ERR-007 | CMP-004; API-037 | UT-001, UT-004; FT-030; BRT-008 to BRT-012 |  |
| FR-026 | Proposal M5 FE-2, Section 3.2 | ALG-001, ADR-003, Fig. 4.7 | CMP-004, CMP-027 | UT-002, UT-003; FT-031; BRT-035; NFT-008, NFT-011, NFT-012, NFT-015 |  |
| FR-027 | Proposal M5 FE-3 | Fig. 4.7, IF-006, ERR-001 | CMP-004; API-035 | FT-032; IT-006; NFT-002 |  |
| FR-028 | Proposal M6 FE-1 | ADR-012, history_entries table, SCR-010, SCR-015 | CMP-005, CMP-010, CMP-021; API-038 | UT-022; FT-033; IT-014 |  |
| FR-029 | Proposal M6 FE-2 | outcomes table, SCR-010 | CMP-005, CMP-010, CMP-021; API-038 | FT-034; IT-014 |  |
| FR-030 | Proposal M6 FE-3 | ADR-012, SCR-010 | CMP-005, CMP-010; API-039, API-040 | FT-035; BRT-040; IT-014 |  |
| FR-031 | Proposal M7 FE-1 | ALG-006, qr_challenges table, SCR-011 | CMP-009, CMP-014; API-023, API-024 | UT-023; FT-036; BRT-013 to BRT-016 |  |
| FR-032 | Proposal M7 FE-2 | Fig. 4.7, ADR-007, SEC-008 | CMP-007, CMP-008, CMP-019; API-032 | FT-037; IT-006 |  |
| FR-033 | Proposal M7 FE-3 | SCR-011 | CMP-008, CMP-009 | FT-038; IT-006 |  |
| FR-034 | Proposal M7 FE-5 | ADR-007, Fig. 4.12, SCR-011 | CMP-008, CMP-009; API-033 | FT-039; IT-006 |  |
| FR-035 | Proposal M8 FE-1 | SCR-012, Fig. 4.23 | CMP-010, CMP-011 | FT-040; NFT-024 |  |
| FR-036 | Proposal M8 FE-2 | ADR-009, ALG-006, ALG-007, SCR-013 | CMP-010, CMP-013, CMP-014; API-020, API-021, API-023 to API-025 | UT-026 to UT-029; FT-041; BRT-037; IT-012 |  |
| FR-037 | Proposal M8 FE-3, Section 8.2 | Fig. 4.9, ALG-007, SEC-005, SEC-013, SCR-016 | CMP-010, CMP-013, CMP-017, CMP-026; API-011, API-028, API-029 | UT-028; FT-042; BRT-025 to BRT-027; IT-013 |  |
| FR-038 | Proposal M8 FE-4 | pairings table, SCR-014 | CMP-010; API-026, API-027 | FT-043; IT-014 |  |
| FR-039 | Proposal M8 FE-5 | ADR-009, service_providers table, SCR-017 | CMP-011, CMP-018; API-017, API-018, API-042 | UT-038; FT-044; BRT-030; IT-015 |  |
| FR-040 | Proposal M8 FE-6 | ALG-009, TXN-004, SEC-006, SCR-020 | CMP-011, CMP-018; API-043, API-044 | UT-034, UT-035; FT-045, FT-053; BRT-018; IT-015; NFT-018, NFT-019 |  |
| FR-041 | Proposal M8 FE-7 | ADR-003, service_provider_requirements table, SCR-019 | CMP-011, CMP-018; API-045, API-046 | FT-046; BRT-019, BRT-020; IT-015; NFT-006 |  |
| FR-042 | Proposal M8 FE-8 | ADR-012, SCR-018 | CMP-011, CMP-021; API-047, API-048 | FT-047 |  |
| FR-043 | Proposal Section 3.3 | ADR-005, Fig. 4.7, Fig. 4.12, verification_sessions table | CMP-018, CMP-019; API-030 | UT-016; FT-048, FT-053; BRT-017 to BRT-020; IT-004; NFT-025 |  |
| FR-044 | Proposal Section 3.3, Section 8.2 | ADR-005, ALG-002, ALG-003, SEC-001 to SEC-003, TXN-001, TXN-002 | CMP-020, CMP-027; API-035 | UT-006 to UT-017; FT-049, FT-051; BRT-001 to BRT-007; IT-009, IT-016; NFT-001, NFT-009 to NFT-013, NFT-025 |  |
| FR-045 | Proposal M7 FE-5, Section 3.3 | ADR-005, ADR-012, outcomes table, TXN-001 | CMP-021; API-031, API-033 | UT-015; FT-050, FT-052; BRT-036; IT-006, IT-016; NFT-009, NFT-010 |  |

##  Conclusion, Limitations and Future Enhancements

### 6.8.1 Conclusion

NexusID is a privacy-preserving identity verification system made of an Android application, a Chrome extension, a web portal, and a backend server. This document specified the system in 45 functional requirements, 24 business rules, and 26 non-functional requirements with measurable targets. It designed the system as a layered client-server architecture in which the End User holds the credentials, the Credential Issuer signs predicate claims, and the backend server verifies each proof and records one outcome without storing any claim value. It also planned 178 test cases that trace to every functional requirement.

The sprint plan of Section 4.7.3 implements all 31 High priority requirements by the end of Sprint 3 and keeps Sprint 4 for stabilization and testing. The extent to which the requirements and the objectives of the project proposal are achieved is stated only after the tests are executed. This section is then updated with the final status of the requirements and with the pass rate of Table 6.12.

### 6.8.2 Limitations

The limitations are of two kinds. Table 6.16 lists boundaries that the project has chosen. Table 6.17 lists limitations that are known at the time of writing, which come from work that is not complete or from design choices with a known effect. Table 6.17 is updated after the tests are run.

***Table 6.16: Deliberate Scope Boundaries***

| Boundary | Reason | Reference |
| --- | --- | --- |
| Android only. There is no iOS application. | One platform with hardware-backed key storage keeps the prototype testable. | OE-001 |
| Google Chrome only. | The extension is built for one browser. | OE-002 |
| Credential issuance is simulated by team-operated issuer services and is not integrated with NADRA or other institutions. | Real systems are not accessible. The registry lets real issuers be added without changing the verification workflow. | CON-010, ADR-002 |
| Identity proofing before issuance and the decision to revoke remain with the issuer. | NexusID enforces the decision of the issuer and does not make it. | ASM-002, ADR-006 |
| A fixed catalog of nine predicate claims in four attribute categories. Driving license and medical eligibility are excluded for now. | SD-JWT discloses claims but does not compute conditions, so the issuer signs each condition. | ADR-003, FR-005 |
| An internet connection is required. There is no offline verification. | Notification, proof submission, and backend verification need a connection. | OE-005 |
| One Docker host and no production-scale hosting. | The prototype is built for evaluation. | Section 5.5 |
| The user interface is in English only. | Scope of the prototype. | UI-009 |
| Service Providers rely on the outcome returned by NexusID and cannot verify a proof themselves. | Verification logic, registries, and replay protection exist once. | ADR-005, ASM-005 |

***Table 6.17: Known Limitations at the Time of Writing***

| Limitation | Effect | Plan |
| --- | --- | --- |
| The mobile application does not yet mount its screens, the issuer services have no simulation mode, and pairing, QR sign-in, account recovery, and issuer revocation are not built. | No credential can be issued and the verification flow cannot run end to end. | Sprints 1 to 3 (RISK-001 to RISK-003) |
| Service Provider API keys are stored in plain text and there is no rate limiting. | The security requirements for API keys are not yet met. | Sprint 2 (RISK-006) |
| The extension uses a fixed local backend address and polls every 5 s. | The extension works only on the development machine, and a result can appear up to 5 s late. A stopped Manifest V3 service worker can delay polling. | Sprint 1 (RISK-007, ADR-007) |
| The portal dashboards show fixed values. | The portal does not yet reflect real activity. | Sprint 3 (RISK-008) |
| Automated tests cover only the backend verification flow, and the tests of this chapter have not been executed. | The pass rate and the non-functional targets are not yet known. | Sprints 1 to 4 (RISK-009) |
| TLS 1.3 at the reverse proxy is not yet configured. | CON-012 is not yet met. | Sprint 1 (RISK-013) |
| The age of a proof is measured against the clock of the phone and no tolerance is allowed. | A phone clock that is more than 60 s wrong makes every proof fail as too old. | Decision open (TBD-006) |
| Device login challenges are held in the memory of the backend server. | They are lost when the server restarts and they work with one backend instance only. | Accepted for the prototype |
| A private key cannot be recovered after the application is reinstalled or the device is lost. | The End User must recover the account and obtain new credentials. | By design (ADR-008, FR-037) |
| Push delivery and Android Keystore behavior depend on the device and the network. | Delivery time and key handling can differ between devices. | Measured in Sprint 4 (RISK-004, RISK-010) |

### 6.8.3 Future Enhancements

The enhancements below are outside the committed scope and are realistic next steps.

- **Zero-knowledge proofs for threshold conditions.** An issuer could sign the date of birth once, and a zero-knowledge proof would show that the age is above a threshold. This removes the need for a signed predicate claim for each threshold and keeps the date of birth hidden.

- **Audit trail on a permissioned blockchain (Hyperledger Fabric).** Outcome and revocation records could be written to a tamper-evident ledger. It stays outside the verification path because ledger confirmation is too slow for a live request.

- **Machine learning fraud detection.** A model could flag unusual request patterns, such as bursts of sessions or repeated failed proofs, for review.

- **iOS application and other browsers.** An iOS wallet and extensions for Firefox and Edge would widen the reach of the system.

- **Real issuer integration.** National identity, education, enrollment, and employment issuers could be registered in the issuer public key registry, using official interfaces and public key infrastructure, instead of the simulated services.

- **Further attribute categories.** Driving license validity and medical eligibility could be added as new categories with their own predicate claims.

- **Engineering improvements.** A push channel or WebSocket for the extension instead of polling, a challenge store shared by several backend instances, a clock tolerance for proof age, and further interface languages.

## 6.9 Chapter Summary

This chapter planned the verification of NexusID. It defined 178 test cases: 42 unit, 53 functional, 40 business rules, 16 integration, and 27 non-functional. It set up the test summary and the defect log, traced all 45 functional requirements to design, implementation, and tests, and stated the conclusion, the limitations, and the future enhancements. The test cases may change as the implementation develops, and the results are added when the tests are executed. The References and Appendices follow.

# References

[1] D. Fett, K. Yasuda, and B. Campbell. "Selective Disclosure for JWTs (SD-JWT)." RFC 9901. IETF Datatracker. https://datatracker.ietf.org/doc/rfc9901/ (accessed Mar. 2026).

[2] Secure Hash Standard (SHS), FIPS PUB 180-4, 2015.

[3] K. Baseer, H. Abdullah, and S. Ur Rehman, "NexusID Project Proposal," Version 3.0, Air University, Islamabad, Pakistan, Jul. 2026.

[4] M. Jones, J. Bradley, and N. Sakimura. "JSON Web Token (JWT)." RFC 7519. IETF Datatracker. https://datatracker.ietf.org/doc/html/rfc7519 (accessed Mar. 2026).

[5] Y. Zhu et al., "Supervised and revocable decentralized identity privacy protection scheme," Secur. Saf., vol. 3, art. no. 2024013, Oct. 2024, doi: 10.1051/sands/2024013.

[6] J. Fang et al., "Privacy-enhanced distributed revocable identity management scheme based self-sovereign identity," J. Cloud Comput., vol. 13, art. no. 154, Nov. 2024, doi: 10.1186/s13677-024-00715-8.

[7] M. Sporny, T. Longley, D. Chadwick, and O. Steele. "Verifiable Credentials Data Model v2.0." W3C Recommendation. W3C. https://www.w3.org/TR/vc-data-model-2.0/ (accessed Mar. 2026).

[8] Unified Modeling Language (UML), Version 2.5.1, OMG formal/17-12-05, 2017.

[9] M. Jones. "JSON Web Algorithms (JWA)." RFC 7518. IETF Datatracker. https://datatracker.ietf.org/doc/html/rfc7518 (accessed Oct. 2026).

[10] E. Rescorla. "The Transport Layer Security (TLS) Protocol Version 1.3." RFC 8446. IETF Datatracker. https://datatracker.ietf.org/doc/html/rfc8446 (accessed Oct. 2026).

# Appendices

## Appendix A: Use Case List

***Table A-1: Use Case List***

| UC ID | Use Case Name | Primary Actor | Secondary Actor | Related FR | Main Tests |
| --- | --- | --- | --- | --- | --- |
| UC-001 | Register Account | End User | None | FR-001, FR-002 | FT-001 to FT-004 |
| UC-002 | Pair Mobile App with Browser Extension | End User | None | FR-003, FR-031 | IT-003 |
| UC-003 | Submit Attribute for Credential Issuance | End User | Credential Issuer | FR-004 to FR-008, FR-012 | IT-001, IT-002 |
| UC-004 | Respond to Verification Request | End User | Service Provider | FR-015, FR-019 to FR-027 | IT-006 to IT-009 |
| UC-005 | Manage Credential Wallet | End User | Credential Issuer | FR-009 to FR-016 | IT-010 |
| UC-006 | View Verification History | End User | None | FR-028 to FR-030 | IT-014 |
| UC-007 | Recover Account After Device Loss | End User | Credential Issuer | FR-002, FR-007, FR-037 | IT-013 |
| UC-008 | Register and Configure Verification Requirements | Service Provider | None | FR-035, FR-039, FR-041 | IT-015 |
| UC-009 | Generate and Rotate API Key | Service Provider | None | FR-040 | IT-015 |
| UC-010 | Monitor Verification Logs | Service Provider | None | FR-042 | FT-047 |
| UC-011 | Issue Signed Credential | Credential Issuer | End User | FR-004, FR-005, FR-007 | IT-001 |
| UC-012 | Revoke Issued Credential | Credential Issuer | End User | FR-017, FR-018 | IT-011 |
| UC-013 | Sign In to Web Portal | End User | None | FR-035, FR-036, FR-038 | IT-012 |
| UC-014 | Request Verification | Service Provider | End User | FR-043 to FR-045 | IT-004, IT-006 |

## Appendix B: Functional Requirements List

***Table ******B******-1: ******Functional Requirements ******List***

| **FR ID** | **Functional Requirement** | **Module ID** |
| --- | --- | --- |
| FR-001 | Account Registration | MOD-1 |
| FR-002 | Device Key Generation and Storage | MOD-1 |
| FR-003 | Device Pairing via QR Code | MOD-1 |
| FR-004 | Issuer Public Key Registry | MOD-1 |
| FR-005 | Predicate Claim Catalog | MOD-1 |
| FR-006 | Attribute Submission for Credential Issuance | MOD-1 |
| FR-007 | Credential Issuance and Storage | MOD-1 |
| FR-008 | National Identity Information Upload | MOD-1 |
| FR-009 | Profile Editing | MOD-1 |
| FR-010 | View Stored Credentials | MOD-2 |
| FR-011 | Add, Update, and Delete Credentials | MOD-2 |
| FR-012 | Credential Protection | MOD-2 |
| FR-013 | Credential Invalidation on Attribute Update | MOD-2 |
| FR-014 | Re-Issuance After Invalidation | MOD-2 |
| FR-015 | In-App Authentication | MOD-2 |
| FR-016 | Credential Expiry | MOD-2 |
| FR-017 | Issuer Revocation Request Processing | MOD-2 |
| FR-018 | Revoked Credential Status and Notification | MOD-2 |
| FR-019 | Real-Time Verification Notification | MOD-3 |
| FR-020 | Verification Request Summary Display | MOD-3 |
| FR-021 | Approve or Decline Verification Request | MOD-4 |
| FR-022 | Trigger Proof Generation on Approval | MOD-4 |
| FR-023 | Notify Platform on Rejection | MOD-4 |
| FR-024 | Verification Request Expiry | MOD-4 |
| FR-025 | Validate Requested Condition Against Stored Credential | MOD-5 |
| FR-026 | Generate Selective Disclosure Proof | MOD-5 |
| FR-027 | Submit Proof to Backend | MOD-5 |
| FR-028 | View Verification History | MOD-6 |
| FR-029 | Display Verification Request Details | MOD-6 |
| FR-030 | Delete Verification History Entries | MOD-6 |
| FR-031 | Extension Pairing QR Code Generation | MOD-7 |
| FR-032 | Detect and Relay Verification Request | MOD-7 |
| FR-033 | Display In-Browser Request Notification | MOD-7 |
| FR-034 | Display Verification Result | MOD-7 |
| FR-035 | Role Selection at Login | MOD-8 |
| FR-036 | User Sign-In via QR Code | MOD-8 |
| FR-037 | Account Recovery via Re-Issuance | MOD-8 |
| FR-038 | User Dashboard Display | MOD-8 |
| FR-039 | Service Provider Registration | MOD-8 |
| FR-040 | API Key Generation and Rotation | MOD-8 |
| FR-041 | Configure Verification Requirements | MOD-8 |
| FR-042 | Service Provider Dashboard Display | MOD-8 |
| FR-043 | Verification Session Creation | MOD-8 |
| FR-044 | Backend Proof Verification | MOD-8 |
| FR-045 | Verification Result Retrieval | MOD-8 |

## Appendix C: Glossary

This glossary adds the terms used in Chapters 4 to 6 to the definitions of Table 3 in Chapter 1.

***Table ******C******-1: Additional Terms***

| Term | Definition |
| --- | --- |
| Attribute Category | One of National Identity, Education, Enrollment, or Employment. Each category has its own issuer. |
| Audit Record | A stored record of a security-relevant event. It holds metadata and never a claim value. |
| Challenge | A random value that a device signs to prove that it holds its private key. |
| Container | An isolated process started from an image by Docker. |
| Decision Table | A table of conditions and actions from which test cases for business rules are derived. |
| Disclosure | The part of an SD-JWT that reveals one claim. |
| Docker Compose | The tool that starts and stops the services of the system from one configuration file. |
| Healthcheck | A periodic check that a container responds correctly. |
| Idempotent | Describes a request that has the same effect when it is repeated as when it is made once. |
| JWKS | JSON Web Key Set, a published list of public keys. |
| JWS | JSON Web Signature, the signed compact form of a token. |
| Key Binding JWT | A JWT signed with the device key that ties a proof to one session, one nonce, and one time. |
| Outcome | The single recorded result of a verification session: verified, failed, declined, or expired. |
| Pairing Token | The token issued to the extension when a pairing completes. |
| Poll Secret | The secret held by a waiting browser or portal page while it polls the state of a QR challenge. |
| Predicate Code | The identifier of a predicate claim in the catalog, for example AGE_OVER_18. |
| Presentation | The SD-JWT that the End User sends: the issuer-signed JWT and the selected disclosure. |
| Proof Validity Window | The time, 60 s by default, within which a proof is accepted after it is made. |
| QR Validity Window | The time, 120 s by default, within which a QR code can be scanned. |
| Rate Limit | The largest number of requests that is accepted in a period of time. |
| Response Window | The time, 120 s by default and counted from session creation, in which a request can be answered. |
| Reverse Proxy | A server that receives client connections and forwards them to the services behind it. Nginx is used. |
| Sprint | A two-week time-box of the Scrum process. |
| Traceability Matrix | A table that links each requirement to its design, implementation, and tests. |

## Appendix D: TBD List

***Table****** D******-1: TBD List***

| ID | Description | Affects | Owner | Resolve By |
| --- | --- | --- | --- | --- |
| TBD-001 | Versions of the mobile libraries in Table 5.2 to be declared and pinned in the mobile package manifest. | Table 5.2 | Hussain Abdullah | Sprint 1 |
| TBD-002 | Camera library for scanning QR codes on the phone. | FR-003, FR-036, FR-037, HI-001 | Hussain Abdullah | Sprint 1 |
| TBD-003 | SMTP library for the confirmation emails. | CI-001, CI-006 | Safi ur Rehman | Sprint 3 |
| TBD-004 | Local certificate authority for the demonstration and the way the phone trusts it. | CON-012, Section 5.5.3 | Khuzaifa Baseer | Sprint 1 |
| TBD-005 | Build, test, and deployment pipeline. | Section 5.5.5 | Team | Sprint 2 |
| TBD-006 | Clock tolerance for the age of a proof. | FR-044, BR-022 | Safi ur Rehman | Sprint 2 |

## Appendix E: Sample Test Data

The data is synthetic. It contains no real person and no real credential. The test passwords and keys are created locally and are not recorded here.

***Table ******E******-1: Test Accounts and Devices***

| ID | Type | Description |
| --- | --- | --- |
| EU-01 | End User | Name Test User One, email user1@example.test. Holds all four credentials. |
| EU-02 | End User | Name Test User Two, email user2@example.test. Used for the underage case and for account recovery. |
| SP-01 | Service Provider | Platform name Shop A, email shopa@example.test. Requires AGE_OVER_18. |
| SP-02 | Service Provider | Platform name Portal B, email portalb@example.test. Used for the cross-provider access tests. |
| DEV-01 | Android device | Physical device with Android 7.0 (API level 24) or later and hardware-backed Keystore. |
| DEV-02 | Android device | Second device that replaces DEV-01 in the recovery tests. |
| BR-01 | Browser | Google Chrome, current stable release, with the extension loaded. |

***Table ******E******-2: Seeded Attribute Records of the Simulated Issuers***

| Record | Category | Attribute Values | Predicate Claims Signed |
| --- | --- | --- | --- |
| SR-01 | National Identity | Date of birth 2000-01-01, nationality Pakistani | AGE_OVER_18, AGE_OVER_21, NATIONALITY_PAKISTANI |
| SR-02 | National Identity | Date of birth 2010-06-01, nationality Pakistani | NATIONALITY_PAKISTANI |
| SR-03 | Education | Degree BS Software Engineering | DEGREE_BACHELOR_OR_HIGHER |
| SR-04 | Enrollment | Status enrolled, CGPA 3.2 | ENROLLED_CURRENT, CGPA_AT_LEAST_2_0, CGPA_AT_LEAST_3_0 |
| SR-05 | Employment | Status active | EMPLOYMENT_ACTIVE |

CGPA_AT_LEAST_3_5 is not signed for SR-04, which gives a case where the condition is not met.

***Table ******E******-3: Predicate Claim Catalog***

| Predicate Code | Category | Label |
| --- | --- | --- |
| AGE_OVER_18 | National Identity | Age over 18 |
| AGE_OVER_21 | National Identity | Age over 21 |
| NATIONALITY_PAKISTANI | National Identity | Nationality is Pakistani |
| DEGREE_BACHELOR_OR_HIGHER | Education | Holds a bachelor’s degree or higher |
| ENROLLED_CURRENT | Enrollment | Currently enrolled |
| CGPA_AT_LEAST_2_0 | Enrollment | CGPA at least 2.0 |
| CGPA_AT_LEAST_3_0 | Enrollment | CGPA at least 3.0 |
| CGPA_AT_LEAST_3_5 | Enrollment | CGPA at least 3.5 |
| EMPLOYMENT_ACTIVE | Employment | Employment is active |

***Table ******E******-4: Boundary Values and Altered Artifacts***

| ID | Item | Value or Change |
| --- | --- | --- |
| BV-01 | Proof age | 59 s, 60 s, 61 s |
| BV-02 | QR code age | 100 s, 119 s, 121 s |
| BV-03 | Response window | Answer at 119 s and at 121 s after session creation |
| BV-04 | Credential expiry | One second before expiry, at expiry, 366 days after issue |
| BV-05 | Password length | 7 and 8 characters |
| BV-06 | Burst of API requests | 120 requests in one minute with one key |
| AL-01 | Altered issuer JWT | One byte of the issuer-signed JWT changed |
| AL-02 | Altered disclosure | One byte of the disclosure changed |
| AL-03 | Altered key binding JWT | One byte of the key binding JWT changed |
| AL-04 | Foreign proof | A proof made for another session or with another nonce |
| AL-05 | Replayed proof | The same proof submitted a second time |
| AL-06 | Unregistered issuer key | A credential signed with a key that is not in the registry |

		

	

	 ------------------------------------------ END OF DOCUMENT ----------------------------------------

	

NexusID – SRS | SDS								           Page 17