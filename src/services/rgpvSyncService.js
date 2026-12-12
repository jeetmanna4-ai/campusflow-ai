import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import { ENV } from "../config/env.js";
import { getDb } from "../db/database.js";
import { broadcastNotification } from "./notificationService.js";

const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });

const RGPV_HOME_URL = "https://www.rgpv.ac.in/";
const RGPV_SCHEME_URL = "https://www.rgpv.ac.in/Uni/frm_ViewScheme.aspx";
const RGPV_TIMETABLE_URL = "https://www.rgpv.ac.in/Uni/frm_ViewTT.aspx";
const RGPV_EXAM_URL = "https://www.rgpv.ac.in/AboutRGTU/Examination.aspx";
const JNCT_NEWS_URL = "https://www.jnctbhopal.ac.in/news-events/";
const LNCT_WP_API_URL = "https://lnct.ac.in/wp-json/wp/v2/posts?per_page=8";

const BROWSER_FETCH_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
};

const INITIAL_RGPV_PYQS = [
    {
        id: "pyq-bt101",
        branch: "All First Year",
        semester: "Semester 1",
        subject_code: "BT-101",
        subject_name: "Engineering Chemistry",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Water Treatment: Hardness, EDTA Method, Boiler Troubles (Scale & Sludge, Priming/Foaming)",
            "Lubricants & Corrosion: Viscosity Index, Flash/Fire Point, Electrochemical Corrosion Control",
            "Polymers & Elastomers: Nylon-6,6, Bakelite, PVC, Biodegradable Polymers",
            "Spectroscopy: Beer-Lambert Law, UV-Vis & IR Vibrational Stretching Bands",
            "Phase Rule: Gibb's Phase Rule, 1-Component Water System & Lead-Silver Eutectic System"
        ],
        important_questions: [
            "Explain EDTA complexometric titration to determine temporary and permanent hardness with balanced reactions (7 Marks, repeated 2023-2025).",
            "Derive the Phase Rule F = C - P + 2 and sketch the labeled Phase Diagram of Water System (7 Marks).",
            "Compare Galvanic and Concentration Cell Corrosion; explain cathodic protection methods (7 Marks).",
            "Write preparation, properties, and engineering applications of Bakelite and Nylon-6,6 (7 Marks)."
        ],
        gemini_summary: "RGPV BT-101 consistently weights Water Softening + EDTA numericals, Water/Pb-Ag Phase Diagrams, Corrosion prevention, and Polymer synthesis across Units 1-5."
    },
    {
        id: "pyq-bt201",
        branch: "All First Year",
        semester: "Semester 2",
        subject_code: "BT-201",
        subject_name: "Engineering Physics",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Quantum Mechanics: de Broglie Hypothesis, Heisenberg Uncertainty, Schrodinger Wave Equation in 1D Box",
            "Wave Optics: Newton's Rings, Michelson Interferometer, Fraunhofer Single-Slit Diffraction",
            "Nuclear & Lasers: Ruby Laser, He-Ne Laser, Optical Fiber Acceptance Angle & Numerical Aperture",
            "Electrostatics & Dielectrics: Gauss Law, Continuity Equation, Maxwell Equations Differential Forms"
        ],
        important_questions: [
            "Derive time-independent Schrodinger wave equation and obtain energy eigenvalues for a particle in a 1D infinite potential box (7 Marks).",
            "Obtain condition for bright and dark fringes in Newton's Rings; show how wavelength of monochromatic light is measured (7 Marks).",
            "Explain construction and population inversion in He-Ne Laser with 4-level energy diagram (7 Marks).",
            "Derive Numerical Aperture and Acceptance Angle of a step-index optical fiber with solved numerical (7 Marks)."
        ],
        gemini_summary: "High-yield RGPV BT-201 topics: 1D Potential Well, Newton's Rings derivations, He-Ne/Ruby Lasers, Optical Fiber NA numericals, and Maxwell's 4 Equations."
    },
    {
        id: "pyq-bt202",
        branch: "CSE",
        semester: "Semester 2",
        subject_code: "BT-202",
        subject_name: "Mathematics-II (ODE, PDE & Vector Calculus)",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Higher Order Linear ODE: Cauchy-Euler Equations, Method of Variation of Parameters",
            "PDE Formation & Charpit's Method, Solution of Wave/Heat Equation by Separation of Variables",
            "Complex Variables: Analytic Functions, Cauchy-Riemann Equations, Cauchy Integral Formula",
            "Vector Calculus: Divergence, Curl, Green's, Stokes' and Gauss Divergence Theorems"
        ],
        important_questions: [
            "Solve (D^2 + 4)y = tan(2x) using Method of Variation of Parameters (7 Marks).",
            "Verify Green's / Gauss Divergence Theorem for a given vector field over a closed surface/region (7 Marks).",
            "Find the analytic function f(z) = u + iv whose real part u = e^x(x cos y - y sin y) using Milne-Thomson Method (7 Marks).",
            "Solve partial differential equation using Charpit's method or Separation of Variables (7 Marks)."
        ],
        gemini_summary: "BT-202 RGPV pattern regularly asks 1 Variation of Parameters problem, 1 Milne-Thomson CR-equation proof, and 1 Gauss/Stokes integral theorem."
    },
    {
        id: "pyq-cs303",
        branch: "CSE",
        semester: "Semester 3",
        subject_code: "CS-303",
        subject_name: "Data Structures",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Stacks & Queues: Infix-to-Postfix Conversion, Circular Queue & Priority Queue Algorithms",
            "Linked Lists: Singly, Doubly, Circular Linked List Insertion/Deletion & Polynomial Addition",
            "Trees: Binary Search Tree Deletion, AVL Rotations (LL, RR, LR, RL), B-Tree Insertion",
            "Graphs & Hashing: BFS, DFS, Prim's/Kruskal's MST, Dijkstra, Chaining & Linear Probing"
        ],
        important_questions: [
            "Write step-by-step algorithm to convert an Infix expression into Postfix form and evaluate it with stack trace (7 Marks).",
            "Construct an AVL Tree by inserting a sequence of keys showing all LL, RR, LR, RL rotations clearly (7 Marks).",
            "Compare Prim's and Kruskal's Minimal Spanning Tree algorithms with a weighted graph trace (7 Marks).",
            "Explain Collision Resolution techniques in Hashing: Open Addressing vs Separate Chaining (7 Marks)."
        ],
        gemini_summary: "CS-303 RGPV papers heavily emphasize AVL rotations, Infix-to-Postfix traces, Linked List pointer routines, and Dijkstra/MST graph traces."
    },
    {
        id: "pyq-cs304",
        branch: "CSE",
        semester: "Semester 3",
        subject_code: "CS-304",
        subject_name: "Digital Systems",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Number Systems, 2's Complement, K-Map Minimization (4-variable SOP/POS with Don't Care)",
            "Combinational Circuits: Full Adder, Multiplexer 8:1/4:1, Decoder, Magnitude Comparator",
            "Sequential Logic: SR, JK (Master-Slave), D, T Flip-Flops, Mod-N Asynchronous & Synchronous Counters",
            "Logic Families & ADC/DAC: TTL vs CMOS Characteristics, R-2R Ladder DAC"
        ],
        important_questions: [
            "Minimize the 4-variable Boolean function F(A,B,C,D) with don't-care terms using Karnaugh Map and realize with NAND gates only (7 Marks).",
            "Design a 4-bit synchronous Mod-10 (BCD) counter using JK Flip-Flops with state excitation table (7 Marks).",
            "Implement a Full Adder and Boolean expressions using 4:1 / 8:1 Multiplexer (7 Marks).",
            "Compare TTL and CMOS logic families on propagation delay, fan-out, noise margin, and power dissipation (7 Marks)."
        ],
        gemini_summary: "RGPV CS-304 guarantees K-Map + NAND/NOR realization, Synchronous Counter design via JK/D Flip-Flops, and MUX/Decoder circuit questions."
    },
    {
        id: "pyq-cs402",
        branch: "CSE",
        semester: "Semester 4",
        subject_code: "CS-402",
        subject_name: "Analysis & Design of Algorithms",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Asymptotic Notations & Master Theorem Recurrences, Merge Sort & QuickSort Partition Analysis",
            "Greedy Paradigm: Knapsack (Fractional), Huffman Coding, Job Sequencing with Deadlines",
            "Dynamic Programming: 0/1 Knapsack Table, Matrix Chain Multiplication, LCS, Floyd-Warshall",
            "Backtracking, Branch & Bound, N-Queens, NP-Completeness (P, NP, NP-Hard, NP-Complete)"
        ],
        important_questions: [
            "Apply Dynamic Programming to solve the 0/1 Knapsack or Matrix Chain Multiplication problem with full DP table (7 Marks).",
            "Generate optimal prefix codes using Huffman Coding algorithm for given character frequencies (7 Marks).",
            "Explain Strassen's Matrix Multiplication divide-and-conquer strategy and derive its complexity via Master Theorem (7 Marks).",
            "Distinguish between P, NP, NP-Complete, and NP-Hard problems with Cook's theorem context (7 Marks)."
        ],
        gemini_summary: "CS-402 RGPV recurring questions center on DP tables (0/1 Knapsack, LCS, MCM), Huffman trees, QuickSort/MergeSort recurrences, and NP classes."
    },
    {
        id: "pyq-cs502",
        branch: "CSE",
        semester: "Semester 5",
        subject_code: "CS-502",
        subject_name: "Database Management Systems",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "ER Modeling, Generalization/Aggregation, Relational Algebra Operators & Tuple Calculus",
            "Normalization: Functional Dependencies, Candidate Keys, 1NF, 2NF, 3NF, BCNF Decomposition",
            "Query Optimization, B+ Tree Indexing & Hashing",
            "Transactions: ACID Properties, Conflict Serializability, Two-Phase Locking (2PL), Deadlock Handling"
        ],
        important_questions: [
            "Find all candidate keys and check whether a given relation schema is in 3NF or BCNF; decompose losslessly into BCNF (7 Marks).",
            "Test a given transaction schedule for Conflict Serializability using precedence graph (7 Marks).",
            "Compare Strict 2PL, Timestamp Ordering, and Wound-Wait / Wait-Die deadlock prevention schemes (7 Marks).",
            "Write SQL / Relational Algebra queries involving Joins, GROUP BY, HAVING, and nested subqueries (7 Marks)."
        ],
        gemini_summary: "RGPV CS-502 consistently tests BCNF/3NF decomposition proofs, Conflict Serializability precedence graphs, B+ Trees, and 2PL concurrency."
    },
    {
        id: "pyq-cs601",
        branch: "AIML",
        semester: "Semester 6",
        subject_code: "CS-601",
        subject_name: "Machine Learning",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Supervised Learning: Gradient Descent, Linear/Logistic Regression, Bias-Variance Tradeoff",
            "Decision Trees (ID3, Information Gain, Gini Index), Random Forests, Naive Bayes Classifier",
            "Neural Networks: Perceptron, Multi-Layer Backpropagation Algorithm, Activation Functions",
            "SVM Margins & Kernels, K-Means Clustering, PCA Dimensionality Reduction"
        ],
        important_questions: [
            "Calculate Entropy and Information Gain to build an ID3 Decision Tree from a sample dataset (7 Marks).",
            "Derive weight-update rules for Backpropagation Neural Network using sigmoid activation (7 Marks).",
            "Explain Support Vector Machine maximal margin hyperplane and kernel trick (RBF/Polynomial) (7 Marks).",
            "Compare Precision, Recall, F1-Score, ROC-AUC, and Overfitting mitigation (L1/L2 Regularization) (7 Marks)."
        ],
        gemini_summary: "CS-601 RGPV exams heavily feature numerical ID3 Entropy/Gain calculations, Backpropagation derivation, SVM kernels, and Bias-Variance."
    },
    {
        id: "pyq-it502",
        branch: "IT",
        semester: "Semester 5",
        subject_code: "IT-502",
        subject_name: "Computer Networks & Security",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "OSI vs TCP/IP Layers, Hamming Code, CRC Error Detection, Stop-and-Wait / Go-Back-N ARQ",
            "MAC Sublayer: CSMA/CD, CSMA/CA, Ethernet Frame Format",
            "Network Layer: IPv4 Subnetting, CIDR, Distance Vector vs Link-State Routing (Dijkstra)",
            "Transport & Application: TCP 3-Way Handshake, Congestion Control, DNS, HTTP, RSA Basics"
        ],
        important_questions: [
            "Given a classful/CIDR IPv4 network address, calculate subnets, subnet mask, broadcast address, and host range (7 Marks).",
            "Explain CRC polynomial division error detection with a worked binary generator polynomial example (7 Marks).",
            "Describe TCP 3-way handshake, sliding window flow control, and Slow Start congestion avoidance (7 Marks).",
            "Compare Distance Vector Routing (Count-to-Infinity problem) with Link-State Routing (OSPF) (7 Marks)."
        ],
        gemini_summary: "IT-502 RGPV papers repeatedly include IPv4 CIDR subnetting numericals, CRC division, Go-Back-N ARQ, and TCP congestion control."
    },
    {
        id: "pyq-ec303",
        branch: "ECE",
        semester: "Semester 3",
        subject_code: "EC-303",
        subject_name: "Electronic Devices & Analog Circuits",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "PN Junction Diode, Zener Regulator, Half/Full-Wave & Bridge Rectifiers with Ripple Factor",
            "BJT Biasing (Voltage Divider, Thermal Runaway, Early Effect), CE/CB/CC Configurations",
            "MOSFET Small-Signal Models, Pinch-off, Pinch-off Voltage & Transconductance",
            "Op-Amp (741): Inverting/Non-Inverting, Integrator, Differentiator, Schmitt Trigger"
        ],
        important_questions: [
            "Draw Bridge Rectifier with Capacitor Filter and derive Ripple Factor and Rectification Efficiency (7 Marks).",
            "Analyze Voltage Divider BJT biasing circuit for Q-point stability factor S (7 Marks).",
            "Explain Op-Amp characteristics (CMRR, Slew Rate) and derive output of Differentiator and Instrumentation Amplifier (7 Marks)."
        ],
        gemini_summary: "RGPV ECE 3rd-sem focus: Bridge Rectifier ripple derivation, BJT Q-point bias stability, and Op-Amp integrator/Schmitt trigger circuits."
    },
    {
        id: "pyq-ex402",
        branch: "Electrical",
        semester: "Semester 4",
        subject_code: "EX-402",
        subject_name: "Electrical Machines-I (Transformers & DC Machines)",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Single-Phase Transformer: EMF Equation, Exact Equivalent Circuit, OC & SC Tests, All-Day Efficiency",
            "Three-Phase Transformer Vector Groups (Y-Δ, Δ-Y, Scott Connection) & Parallel Operation",
            "DC Generators: EMF Equation, Armature Reaction, Interpoles, External Characteristics",
            "DC Motors: Torque Equation, Speed Control (Ward-Leonard), Swinburne's Test"
        ],
        important_questions: [
            "Derive condition for maximum efficiency of a single-phase transformer and compute efficiency from OC/SC test readings (7 Marks).",
            "Explain Armature Reaction in DC machines (demagnetizing & cross-magnetizing amp-turns) and remedial measures (7 Marks).",
            "Describe Ward-Leonard speed control of DC motors with neat circuit schematic and merits (7 Marks)."
        ],
        gemini_summary: "RGPV Electrical EX-402 prioritizes OC/SC Transformer efficiency numericals, Scott Connection, Armature Reaction, and Ward-Leonard control."
    },
    {
        id: "pyq-me303",
        branch: "Mechanical",
        semester: "Semester 3",
        subject_code: "ME-303",
        subject_name: "Thermodynamics",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Zeroth & First Law: Steady Flow Energy Equation (SFEE) for Nozzle, Turbine, Compressor",
            "Second Law: Kelvin-Planck & Clausius Statements, Carnot Cycle, Clausius Inequality & Entropy",
            "Properties of Steam: Mollier (h-s) Diagram, Dryness Fraction Measurement (Throttling Calorimeter)",
            "Air Standard Cycles: Otto, Diesel & Dual Cycle Efficiency Derivations"
        ],
        important_questions: [
            "Apply Steady Flow Energy Equation (SFEE) to a steam turbine and supersonic nozzle with numerical (7 Marks).",
            "Derive thermal efficiency of the Air Standard Otto Cycle in terms of compression ratio r and γ (7 Marks).",
            "Prove equivalence of Kelvin-Planck and Clausius statements of the Second Law of Thermodynamics (7 Marks)."
        ],
        gemini_summary: "ME-303 RGPV questions consistently ask SFEE engineering applications, Otto/Diesel cycle P-V & T-S derivations, and Steam Calorimeter problems."
    },
    {
        id: "pyq-ce402",
        branch: "Civil",
        semester: "Semester 4",
        subject_code: "CE-402",
        subject_name: "Structural Analysis-I",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Static & Kinematic Indeterminacy of Trusses, Beams, and Plane Frames",
            "Strain Energy, Castigliano's First & Second Theorems, Unit Load Method Deflections",
            "Rolling Loads & Influence Line Diagrams (ILD) for Simply Supported Beams & Trusses",
            "Three-Hinged & Two-Hinged Parabolic Arches (Horizontal Thrust & Bending Moment)"
        ],
        important_questions: [
            "Determine Horizontal Thrust, Normal Thrust, and Radial Shear for a 3-hinged parabolic arch carrying UDL & point load (7 Marks).",
            "Draw Influence Line Diagrams (ILD) for Shear Force and Bending Moment at a section under rolling UDL/point loads (7 Marks).",
            "Compute vertical deflection at free end of a cantilever / truss using Castigliano's Theorem (7 Marks)."
        ],
        gemini_summary: "CE-402 RGPV exams consistently feature 3-Hinged Arch bending moment numericals, Rolling Load ILD maxima, and Castigliano's deflections."
    },
    {
        id: "pyq-cs501",
        branch: "CSE",
        semester: "Semester 5",
        subject_code: "CS-501",
        subject_name: "Theory of Computation",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Finite Automata: DFA, NFA, NFA with Epsilon Moves, Minimization of DFA, Moore & Mealy Machines",
            "Regular Expressions & Languages: Arden's Theorem, Pumping Lemma for Regular Languages",
            "Context-Free Grammars & Pushdown Automata: Chomsky Normal Form (CNF), Greibach Normal Form (GNF), PDA Design",
            "Turing Machines & Undecidability: Multi-tape TM, Halting Problem, Post Correspondence Problem (PCP)"
        ],
        important_questions: [
            "Convert a given NFA with epsilon transitions into an equivalent minimized DFA with complete transition table (7 Marks).",
            "Convert a Context-Free Grammar into Chomsky Normal Form (CNF) and eliminate unit/useless productions (7 Marks).",
            "Design a Turing Machine that accepts L = { a^n b^n c^n | n >= 1 } and show instantaneous descriptions (7 Marks).",
            "State and prove the Pumping Lemma for Regular Languages and show L = { a^p | p is prime } is not regular (7 Marks)."
        ],
        qa_pairs: [
            {
                question: "Convert a given NFA with epsilon transitions into an equivalent minimized DFA with complete transition table (7 Marks).",
                marks: "7 Marks",
                session: "Dec 2024 / Jun 2025",
                answer: "1. Compute epsilon-closure(q) for every state q in the NFA.\n2. Start DFA state is D0 = epsilon-closure(q0).\n3. For each DFA state S and input symbol a, compute Next = union of epsilon-closure(delta(p, a)) for all p in S.\n4. Repeat until no new subsets arise; any DFA state containing an NFA final state becomes a final state.\n5. Minimize the resulting DFA using Myhill-Nerode equivalence partitioning (0-equivalence splits Final vs Non-Final states, then refine k-equivalence classes until stable)."
            },
            {
                question: "Convert a Context-Free Grammar into Chomsky Normal Form (CNF) and eliminate unit/useless productions (7 Marks).",
                marks: "7 Marks",
                session: "Dec 2025 / Jun 2024",
                answer: "1. Remove useless symbols: keep only generating symbols, then keep only symbols reachable from start symbol S.\n2. Eliminate null (epsilon) productions by finding nullable variables and adding combinations without them.\n3. Eliminate unit productions A -> B by substituting B's direct bodies.\n4. Ensure every production has form A -> BC or A -> a by introducing new variables for terminals inside longer rules and chaining variables pairwise right-to-left."
            },
            {
                question: "Design a Turing Machine that accepts L = { a^n b^n c^n | n >= 1 } and show instantaneous descriptions (7 Marks).",
                marks: "7 Marks",
                session: "Dec 2023 / Dec 2025",
                answer: "1. Scan right from start: replace the leftmost unmarked 'a' with 'X'.\n2. Move right skipping 'a' and 'Y' until leftmost 'b' is found; replace it with 'Y'.\n3. Continue right skipping 'b' and 'Z' until leftmost 'c' is found; replace it with 'Z'.\n4. Rewind left back to the symbol just after the last 'X' and repeat steps 1-3.\n5. Once no 'a' remains, verify only 'Y' and 'Z' remain before blank B; if true, move to accepting halt state."
            }
        ],
        gemini_summary: "CS-501 RGPV exams consistently prioritize NFA-to-DFA subset construction, CFG-to-CNF normalization, PDA construction for palindromes/a^n b^n, and Turing Machine traces."
    },
    {
        id: "pyq-cs701",
        branch: "CSE",
        semester: "Semester 7",
        subject_code: "CS-701",
        subject_name: "Software Architectures & Cloud / Distributed Systems",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024",
        unit_topics: [
            "Architectural Styles: Layered, Pipe-and-Filter, Event-Driven, Microservices vs Monolith",
            "Quality Attributes & Tactics: Availability, Modifiability, Scalability, Performance & Security",
            "Architecture Evaluation: ATAM (Architecture Tradeoff Analysis Method), CBAM & Views (4+1 Model)",
            "Design Patterns & Cloud Deployment: MVC, Broker, API Gateway, Container Orchestration"
        ],
        important_questions: [
            "Compare Monolithic and Microservices architectural styles across scalability, fault isolation, and deployment complexity (7 Marks).",
            "Explain Kruchten's 4+1 Architectural View Model with neat use-cases for each view (7 Marks).",
            "Describe the steps and outputs of ATAM (Architecture Tradeoff Analysis Method) (7 Marks)."
        ],
        gemini_summary: "CS-701 RGPV focuses on architectural styles comparison, 4+1 View Model, ATAM tradeoff analysis, and quality attribute tactics."
    },
    {
        id: "pyq-al501",
        branch: "AIML",
        semester: "Semester 5",
        subject_code: "AL-501",
        subject_name: "Deep Learning & Neural Networks",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024",
        unit_topics: [
            "Perceptron, MLP, Vanishing Gradient & Activation Functions (ReLU, GELU, Sigmoid, Tanh)",
            "Optimization & Regularization: SGD, Adam, Batch Normalization, Dropout, Early Stopping",
            "Convolutional Neural Networks (CNN): Stride, Padding, Pooling, ResNet Skip Connections",
            "Sequence Models & Transformers: LSTM Gates, Self-Attention, Scaled Dot-Product Attention"
        ],
        important_questions: [
            "Explain the vanishing gradient problem in deep networks and how ReLU, BatchNorm, and ResNet residual connections resolve it (7 Marks).",
            "Calculate output feature map dimensions for a 2D convolution layer given input W, kernel K, stride S, and padding P (7 Marks).",
            "Draw and explain LSTM cell architecture showing Forget, Input, and Output gates (7 Marks)."
        ],
        gemini_summary: "AIML RGPV papers test CNN output shape numericals, Backpropagation/Adam optimization, LSTM gate equations, and Transformer attention."
    },
    {
        id: "pyq-it602",
        branch: "IT",
        semester: "Semester 6",
        subject_code: "IT-602",
        subject_name: "Web Technology & Full-Stack Engineering",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024",
        unit_topics: [
            "HTTP/HTTPS Protocol, RESTful APIs, Status Codes, CORS & JWT/Session Security",
            "Semantic HTML5, Responsive CSS Grid/Flexbox, DOM Event Propagation & Delegation",
            "Modern JavaScript Async/Await, Promises, Closures & JSON Data Exchange",
            "Server-Side Rendering, MVC Frameworks, Relational DB Connectivity & SQL Injection Prevention"
        ],
        important_questions: [
            "Explain Event Loop, Call Stack, Microtask Queue, and Macrotask Queue in JavaScript with an example trace (7 Marks).",
            "Compare Session-based cookies vs JWT authentication and list defenses against XSS and CSRF attacks (7 Marks).",
            "Explain CSS Flexbox vs CSS Grid layout with responsive breakpoint code snippet (7 Marks)."
        ],
        gemini_summary: "IT-602 RGPV exams feature JS Event Loop execution, HTTP/REST design, web security (XSS/CSRF/SQLi), and responsive CSS layout questions."
    },
    {
        id: "pyq-ec502",
        branch: "ECE",
        semester: "Semester 5",
        subject_code: "EC-502",
        subject_name: "Digital Signal Processing (DSP)",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
        unit_topics: [
            "Discrete-Time LTI Systems, Linear vs Circular Convolution & Z-Transform ROC Properties",
            "DFT & FFT: Decimation-in-Time (DIT) and Decimation-in-Frequency (DIF) Radix-2 Butterfly",
            "IIR Filter Design: Impulse Invariant & Bilinear Transformation, Butterworth Low-Pass Approximation",
            "FIR Filter Design: Linear Phase Condition, Hamming/Hanning Window Method"
        ],
        important_questions: [
            "Compute 8-point DFT of sequence x(n) using Radix-2 DIT-FFT butterfly flow graph (7 Marks).",
            "Design a digital Butterworth filter using Bilinear Transformation avoiding frequency warping (7 Marks).",
            "Distinguish FIR and IIR digital filters on stability, phase linearity, feedback, and order (7 Marks)."
        ],
        gemini_summary: "EC-502 RGPV papers guarantee one 8-point DIT/DIF FFT butterfly problem, Z-transform ROC derivation, and IIR Bilinear filter numerical."
    },
    {
        id: "pyq-ex501",
        branch: "Electrical",
        semester: "Semester 5",
        subject_code: "EX-501",
        subject_name: "Power Electronics",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024",
        unit_topics: [
            "Power Semiconductor Switches: SCR Two-Transistor Analogy, IGBT, MOSFET, Gate Drive & Snubber",
            "AC-DC Controlled Rectifiers: Single-Phase & Three-Phase Semi/Full Converters with RL Load",
            "DC-DC Choppers: Buck, Boost, Buck-Boost Continuous Conduction Waveforms",
            "DC-AC Inverters: Single-Phase H-Bridge, 180° & 120° Mode 3-Phase VSI, SPWM Harmonics"
        ],
        important_questions: [
            "Derive average output DC voltage for a single-phase fully controlled bridge rectifier with continuous RL load (7 Marks).",
            "Explain working and voltage-gain derivation of a DC-DC Boost Converter in continuous conduction mode (7 Marks).",
            "Compare 180-degree and 120-degree conduction modes of a Three-Phase Voltage Source Inverter (7 Marks)."
        ],
        gemini_summary: "EX-501 RGPV consistently asks controlled rectifier firing-angle derivations, Buck/Boost waveforms, and 3-phase inverter step waveforms."
    },
    {
        id: "pyq-me502",
        branch: "Mechanical",
        semester: "Semester 5",
        subject_code: "ME-502",
        subject_name: "Heat & Mass Transfer",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024",
        unit_topics: [
            "Conduction: General 3D Heat Equation, Critical Radius of Insulation, Extended Surfaces (Fins)",
            "Convection: Nusselt, Prandtl, Reynolds & Grashof Numbers, Empirical Pipe Flow Correlations",
            "Heat Exchangers: LMTD vs NTU-Effectiveness Method for Parallel & Counter-Flow",
            "Radiation: Stefan-Boltzmann, Planck's Law, Shape Factor Algebra & Radiation Shields"
        ],
        important_questions: [
            "Derive expression for Critical Radius of Insulation for a cylinder r_c = k / h and explain its significance (7 Marks).",
            "Derive LMTD equation for a Counter-Flow Heat Exchanger and solve an effectiveness numerical (7 Marks).",
            "State Kirchhoff's Law, Stefan-Boltzmann Law, and derive net heat exchange between two infinite parallel grey plates with N shields (7 Marks)."
        ],
        gemini_summary: "ME-502 RGPV exams heavily feature Critical Radius of Insulation, Fin efficiency, Counter-flow LMTD/NTU numericals, and Radiation shields."
    },
    {
        id: "pyq-ce503",
        branch: "Civil",
        semester: "Semester 5",
        subject_code: "CE-503",
        subject_name: "Reinforced Cement Concrete (RCC) Design",
        exam_sessions: "Dec 2025, Jun 2025, Dec 2024, Jun 2024",
        unit_topics: [
            "IS 456:2000 Limit State Method, Stress Block Parameters, Balanced, Under & Over-Reinforced Sections",
            "Singly & Doubly Reinforced Beams, T-Beams, Shear Stirrups & Development Length",
            "One-Way & Two-Way Slabs (Restrained Corner Torsion Reinforcement per IS 456)",
            "Axially & Eccentrically Loaded Short Columns & Isolated Pad Footings"
        ],
        important_questions: [
            "Design a Singly Reinforced Rectangular RCC Beam using IS 456 Limit State Method for factored bending moment & shear (7 Marks).",
            "Explain why IS 456 forbids over-reinforced concrete sections and derive limiting moment of resistance M_u,lim for Fe415 steel (7 Marks).",
            "Design a Two-Way Slab with corners held down using IS 456 bending moment coefficients (7 Marks)."
        ],
        gemini_summary: "CE-503 RGPV relies strictly on IS 456:2000 Limit State beam/slab/column numericals, development length checks, and shear stirrup spacing."
    }
];

function cleanPlainString(val) {
    return String(val || "").replace(/[*#`]/g, "").trim();
}

function buildFallbackAnswerForQuestion(qText, subjectCode, subjectName, unitTopics = []) {
    const cleanQ = cleanPlainString(qText);
    const topicHint = unitTopics[0] || `${subjectCode} ${subjectName} core principles`;
    return [
        `1. Core Concept (${subjectCode} - ${subjectName}): Identify the exact theorem, formula, or algorithm requested in "${cleanQ}". Focus on ${topicHint}.`,
        `2. Structured Exam Approach: Start with a clear definition and labeled block/circuit/math diagram, write governing equations or pseudocode step-by-step, and substitute any given boundary conditions clearly.`,
        `3. Scoring & Presentation Tip: Highlight final boxed results with proper SI/asymptotic units and verify edge cases for full RGPV 7-mark credit.`
    ].join("\n");
}

function buildInitialQaPairs(entry) {
    if (Array.isArray(entry.qa_pairs) && entry.qa_pairs.length > 0) {
        return entry.qa_pairs;
    }
    const questions = Array.isArray(entry.important_questions) ? entry.important_questions : [];
    const topics = Array.isArray(entry.unit_topics) ? entry.unit_topics : [];
    return questions.map((qText, idx) => ({
        question: qText,
        marks: "7 Marks",
        session: entry.exam_sessions || "Dec 2023 - Dec 2025",
        answer: buildFallbackAnswerForQuestion(qText, entry.subject_code, entry.subject_name, [topics[idx % Math.max(1, topics.length)]])
    }));
}

function decodeHtmlEntities(str) {
    return String(str || "")
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function deterministicHash12(text) {
    return crypto.createHash("sha256").update(String(text)).digest("hex").slice(0, 12);
}

export function ensureRgpvPyqsSeeded() {
    const db = getDb();
    const now = new Date().toISOString();
    const insertStmt = db.prepare(`
        INSERT OR IGNORE INTO rgpv_pyqs (
            id, branch, semester, subject_code, subject_name, exam_sessions,
            unit_topics_json, important_questions_json, qa_pairs_json, rgpv_scheme_url, gemini_summary,
            source_type, last_synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of INITIAL_RGPV_PYQS) {
        const qaPairs = buildInitialQaPairs(p);
        insertStmt.run(
            p.id,
            p.branch,
            p.semester,
            p.subject_code,
            p.subject_name,
            p.exam_sessions,
            JSON.stringify(p.unit_topics),
            JSON.stringify(p.important_questions),
            JSON.stringify(qaPairs),
            RGPV_SCHEME_URL,
            p.gemini_summary,
            "RGPV Official Syllabus Scheme + Analyzed PYQ Q&A",
            now
        );
    }

    // Backfill existing rows with structured Q&A pairs if empty
    const missingQaRows = db.prepare("SELECT * FROM rgpv_pyqs WHERE qa_pairs_json IS NULL OR qa_pairs_json = '[]'").all();
    const updateQa = db.prepare("UPDATE rgpv_pyqs SET qa_pairs_json = ? WHERE id = ?");
    for (const row of missingQaRows) {
        const seedMatch = INITIAL_RGPV_PYQS.find((x) => x.id === row.id);
        const questions = JSON.parse(row.important_questions_json || "[]");
        const topics = JSON.parse(row.unit_topics_json || "[]");
        const qaPairs = seedMatch
            ? buildInitialQaPairs(seedMatch)
            : questions.map((qText, idx) => ({
                  question: qText,
                  marks: "7 Marks",
                  session: row.exam_sessions || "RGPV Exam Archive",
                  answer: buildFallbackAnswerForQuestion(qText, row.subject_code, row.subject_name, [topics[idx % Math.max(1, topics.length)]])
              }));
        updateQa.run(JSON.stringify(qaPairs), row.id);
    }
}

async function fetchLiveRgpvAlerts() {
    const res = await fetch(RGPV_HOME_URL, {
        headers: { "User-Agent": "CampusFlowAI-JNCT/1.0 (+https://www.rgpv.ac.in)" },
        signal: AbortSignal.timeout(9500)
    });
    if (!res.ok) {
        throw new Error(`RGPV website returned HTTP ${res.status}`);
    }
    const html = await res.text();
    const seenTitles = new Set();
    const items = [];

    // Primary Important Notice Repeater block on rgpv.ac.in
    const anchorRegex = /<a[^>]+href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = anchorRegex.exec(html)) !== null) {
        const href = decodeHtmlEntities(m[1]);
        const title = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, " "));
        if (!title || title.length < 12) continue;

        const isImpNotice = /UcImpNotice/i.test(href);
        const isExamLink = /pdf\/.*\.pdf/i.test(href) || (/Exam|Scheme|frm_ViewTT|Examination/i.test(href) && title.length >= 16);
        if (!isImpNotice && !isExamLink) continue;

        const key = title.toLowerCase();
        if (seenTitles.has(key)) continue;
        seenTitles.add(key);

        let resolvedUrl = RGPV_HOME_URL;
        if (href && !href.startsWith("javascript:")) {
            resolvedUrl = href.startsWith("http") ? href : new URL(href, RGPV_HOME_URL).href;
        }

        items.push({
            institution: "RGPV",
            title,
            publishedDate: new Date().toISOString().slice(0, 10),
            sourceUrl: resolvedUrl
        });
    }

    return items.slice(0, 12);
}

async function fetchLiveJnctNotices() {
    const res = await fetch(JNCT_NEWS_URL, {
        headers: BROWSER_FETCH_HEADERS,
        signal: AbortSignal.timeout(9500)
    });
    if (!res.ok) {
        throw new Error(`JNCT website returned HTTP ${res.status}`);
    }
    const html = await res.text();
    const seen = new Set();
    const items = [];

    const regex = /<a[^>]+href=["'](https?:\/\/(?:www\.)?jnctbhopal\.ac\.in\/blog\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = regex.exec(html)) !== null) {
        const sourceUrl = decodeHtmlEntities(m[1]);
        const title = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, " "));
        if (!title || title.length < 14 || /^read more$/i.test(title)) continue;
        const key = title.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        items.push({
            institution: "JNCT",
            title,
            publishedDate: new Date().toISOString().slice(0, 10),
            sourceUrl
        });
    }
    return items.slice(0, 8);
}

async function fetchLiveLnctNotices() {
    const res = await fetch(LNCT_WP_API_URL, {
        headers: BROWSER_FETCH_HEADERS,
        signal: AbortSignal.timeout(9500)
    });
    if (!res.ok) {
        throw new Error(`LNCT Group website returned HTTP ${res.status}`);
    }
    const posts = await res.json();
    if (!Array.isArray(posts)) return [];

    return posts
        .map((p) => ({
            institution: "LNCT Group",
            title: decodeHtmlEntities(p?.title?.rendered || ""),
            publishedDate: String(p?.date || "").slice(0, 10) || new Date().toISOString().slice(0, 10),
            sourceUrl: String(p?.link || "https://lnct.ac.in/")
        }))
        .filter((x) => x.title.length >= 10)
        .slice(0, 8);
}

function heuristicClassifyNotice(item) {
    const title = item.title || "";
    const t = title.toLowerCase();
    let category = "Academic Calendar";
    let priority = "Normal";
    let semester = "All";

    if (/exam|form|challan|persuasion|challenge|valuation|revaluation/.test(t)) {
        category = "Examination Forms";
        priority = "High";
    } else if (/time\s*table|schedule|date|entrance/.test(t)) {
        category = "Examination Schedules";
        priority = "High";
    } else if (/result/.test(t)) {
        category = "Results";
        priority = "High";
    } else if (/placement|drive|recruit|hiring|job/.test(t)) {
        category = "Placement Drives";
        priority = "High";
    } else if (/sport|cultural|hockey|basketball|competition|seminar|workshop|conference|hackathon|certification|nanotechnology/.test(t)) {
        category = "Workshops";
    }

    const semMatch = title.match(/\b([1-8](?:\s*(?:,|and|&|-|to)\s*[1-8])*)\s*Semester/i);
    if (semMatch) semester = `Sem ${semMatch[1].replace(/\s+/g, " ")}`;
    else if (/ph\.?d/i.test(title)) semester = "Ph.D / Research";
    else if (/polytechnic|diploma/i.test(title)) semester = "Diploma / Polytechnic";

    return {
        category,
        semester,
        priority,
        summary: `Official live notice from ${item.institution}: ${title}. Open the verified ${item.institution} portal link for complete details.`
    };
}

async function classifyRgpvNoticesWithGemini(rawItems) {
    if (!rawItems.length || !ENV.GEMINI_API_KEY) {
        return { usedGemini: false, items: rawItems.map((x) => ({ ...x, ...heuristicClassifyNotice(x) })) };
    }

    try {
        const prompt = `You are categorizing real official university and college notices fetched live from RGPV, JNCT Bhopal, and LNCT Group portals for students.
Return ONLY a JSON array matching the exact input order (length ${rawItems.length}). Each element must be:
{"category":"Examination Forms|Examination Schedules|Results|Academic Calendar|Placement Drives|Scholarships|Workshops","semester":"All or exact semester/program","priority":"High|Normal","summary":"1-2 sentence clean plain text student briefing with no markdown symbols"}

Notices:
${rawItems.map((it, idx) => `${idx + 1}. [${it.institution}] ${it.title}`).join("\n")}`;

        const response = await ai.models.generateContent({
            model: ENV.GEMINI_MODEL,
            contents: prompt,
            config: { temperature: 0.2 }
        });

        const rawText = String(response?.text || "").trim();
        const jsonMatch = rawText.match(/\[[\s\S]*\]/);
        if (!jsonMatch) throw new Error("No JSON array from Gemini");
        const parsed = JSON.parse(jsonMatch[0]);
        if (!Array.isArray(parsed)) throw new Error("Invalid Gemini JSON");

        return {
            usedGemini: true,
            items: rawItems.map((item, idx) => {
                const g = parsed[idx] || {};
                const fallback = heuristicClassifyNotice(item);
                return {
                    ...item,
                    category: String(g.category || fallback.category).trim(),
                    semester: String(g.semester || fallback.semester).trim(),
                    priority: g.priority === "High" ? "High" : fallback.priority,
                    summary: String(g.summary || fallback.summary).replace(/[*#`]/g, "").trim()
                };
            })
        };
    } catch {
        return { usedGemini: false, items: rawItems.map((x) => ({ ...x, ...heuristicClassifyNotice(x) })) };
    }
}

async function refreshPyqsWithGemini(liveNoticeTitles = [], targetFilters = {}) {
    ensureRgpvPyqsSeeded();
    if (!ENV.GEMINI_API_KEY) return 0;

    const db = getDb();
    let pyqs = [];
    if (targetFilters.pyqId) {
        pyqs = db.prepare("SELECT * FROM rgpv_pyqs WHERE id = ?").all(targetFilters.pyqId);
    } else if (targetFilters.branch && targetFilters.branch !== "All") {
        pyqs = db.prepare("SELECT * FROM rgpv_pyqs WHERE branch = ? LIMIT 3").all(targetFilters.branch);
    } else {
        pyqs = db.prepare("SELECT * FROM rgpv_pyqs ORDER BY last_synced_at ASC LIMIT 3").all();
    }
    if (!pyqs.length) return 0;

    let updated = 0;
    const now = new Date().toISOString();
    const noticesContext = liveNoticeTitles.slice(0, 6).join(" | ") || "Standard RGPV CBCS/AICTE Scheme";

    try {
        const prompt = `You are helping update RGPV Bhopal B.Tech Previous Year Question (PYQ) revision guidance based on RGPV scheme subjects and current RGPV exam updates (${noticesContext}).
For each subject listed below, return ONLY a JSON array with the same length (${pyqs.length}), each object having:
{"id":"exact id","geminiSummary":"Concise 2-sentence plain text analysis of last-years RGPV question patterns & high-weightage units (no markdown symbols)","importantQuestionAdd":"One additional realistic high-frequency RGPV exam practice question for this subject (plain text)"}

Subjects:
${pyqs.map((p) => `- id: ${p.id} | ${p.subject_code} ${p.subject_name} (${p.branch}, ${p.semester}) | sessions: ${p.exam_sessions}`).join("\n")}`;

        const response = await ai.models.generateContent({
            model: ENV.GEMINI_MODEL,
            contents: prompt,
            config: { temperature: 0.3 }
        });
        const rawText = String(response?.text || "").trim();
        const jsonMatch = rawText.match(/\[[\s\S]*\]/);
        if (!jsonMatch) return 0;
        const parsed = JSON.parse(jsonMatch[0]);
        if (!Array.isArray(parsed)) return 0;

        for (const item of parsed) {
            const existing = pyqs.find((p) => p.id === item.id);
            if (!existing) continue;

            const cleanSummary = String(item.geminiSummary || existing.gemini_summary).replace(/[*#`]/g, "").trim();
            const qList = JSON.parse(existing.important_questions_json || "[]");
            const extraQ = String(item.importantQuestionAdd || "").replace(/[*#`]/g, "").trim();
            if (extraQ && !qList.some((q) => q.toLowerCase().slice(0, 28) === extraQ.toLowerCase().slice(0, 28))) {
                qList.unshift(extraQ);
                if (qList.length > 6) qList.pop();
            }

            db.prepare(`
                UPDATE rgpv_pyqs
                SET gemini_summary = ?, important_questions_json = ?, last_synced_at = ?
                WHERE id = ?
            `).run(cleanSummary, JSON.stringify(qList), now, existing.id);
            updated += 1;
        }
    } catch {
        return 0;
    }

    return updated;
}

let syncInFlight = null;

export async function syncRgpvLiveUpdates({
    triggerSource = "manual",
    forcePyqRefresh = false,
    syncNotices = true,
    targetBranch = "All",
    targetPyqId = ""
} = {}) {
    if (syncInFlight) return syncInFlight;

    syncInFlight = (async () => {
        ensureRgpvPyqsSeeded();
        const db = getDb();
        const now = new Date().toISOString();

        const portalErrors = [];
        let rgpvItems = [];
        let jnctItems = [];
        let lnctItems = [];

        const [rgpvRes, jnctRes, lnctRes] = await Promise.allSettled([
            fetchLiveRgpvAlerts(),
            syncNotices ? fetchLiveJnctNotices() : Promise.resolve([]),
            syncNotices ? fetchLiveLnctNotices() : Promise.resolve([])
        ]);

        if (rgpvRes.status === "fulfilled") rgpvItems = rgpvRes.value;
        else portalErrors.push(`RGPV: ${rgpvRes.reason?.message || "fetch failed"}`);

        if (jnctRes.status === "fulfilled") jnctItems = jnctRes.value;
        else if (syncNotices) portalErrors.push(`JNCT: ${jnctRes.reason?.message || "fetch failed"}`);

        if (lnctRes.status === "fulfilled") lnctItems = lnctRes.value;
        else if (syncNotices) portalErrors.push(`LNCT Group: ${lnctRes.reason?.message || "fetch failed"}`);

        const combinedLive = syncNotices ? [...rgpvItems, ...jnctItems, ...lnctItems] : rgpvItems;
        let newNoticesCount = 0;
        let geminiUsed = false;

        if (syncNotices && combinedLive.length > 0) {
            const existingIds = new Set(db.prepare("SELECT id FROM notices").all().map((r) => r.id));
            const existingTitles = new Set(db.prepare("SELECT LOWER(title) AS t FROM notices").all().map((r) => r.t));

            const freshAlerts = combinedLive.filter((item) => {
                const prefix = item.institution === "RGPV" ? "rgpv" : item.institution === "JNCT" ? "jnct" : "lnct";
                const id = `${prefix}-${deterministicHash12(item.title)}`;
                return !existingIds.has(id) && !existingTitles.has(item.title.toLowerCase());
            });

            if (freshAlerts.length > 0) {
                const classified = await classifyRgpvNoticesWithGemini(freshAlerts);
                geminiUsed = classified.usedGemini;

                const insertStmt = db.prepare(`
                    INSERT OR IGNORE INTO notices (
                        id, title, category, institution, semester, priority, source_label, source_url,
                        is_verified, is_pinned, published_date, department, body, created_by, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, NULL, ?)
                `);

                for (const item of classified.items) {
                    const prefix = item.institution === "RGPV" ? "rgpv" : item.institution === "JNCT" ? "jnct" : "lnct";
                    const id = `${prefix}-${deterministicHash12(item.title)}`;
                    const isHigh = item.priority === "High" ? 1 : 0;
                    const info = insertStmt.run(
                        id,
                        item.title,
                        item.category,
                        item.institution,
                        item.semester,
                        item.priority,
                        `${item.institution} Official Website (Live Sync)`,
                        item.sourceUrl,
                        isHigh,
                        item.publishedDate || now.slice(0, 10),
                        `${item.institution} Official Portal`,
                        item.summary,
                        now
                    );
                    if (info.changes > 0) {
                        newNoticesCount += 1;
                        if (newNoticesCount <= 4) {
                            broadcastNotification({
                                roles: ["student", "faculty", "club_leader", "librarian", "admin"],
                                category: "notice",
                                entityId: id,
                                type: "notice",
                                title: `[${item.institution} Live Update] ${item.category}`,
                                message: item.title,
                                linkSection: "notices"
                            });
                        }
                    }
                }
            }
        }

        const logId = `rsyn-${crypto.randomUUID().slice(0, 8)}`;
        const status = combinedLive.length === 0 && portalErrors.length > 0 ? "Partial / Unreachable" : "Synced";
        const details = `Live fetched: RGPV (${rgpvItems.length}), JNCT (${jnctItems.length}), LNCT Group (${lnctItems.length}) • Added ${newNoticesCount} new notices${portalErrors.length ? ` • Warnings: ${portalErrors.join("; ")}` : ""}`;

        db.prepare(`
            INSERT INTO rgpv_sync_logs (
                id, trigger_source, fetched_notices_count, new_notices_count,
                pyqs_updated_count, gemini_used, status, details, synced_at
            ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)
        `).run(
            logId,
            triggerSource,
            combinedLive.length,
            newNoticesCount,
            geminiUsed ? 1 : 0,
            status,
            details,
            now
        );

        return {
            status,
            fetchedCount: combinedLive.length,
            rgpvFetched: rgpvItems.length,
            jnctFetched: jnctItems.length,
            lnctFetched: lnctItems.length,
            newNoticesCount,
            geminiUsed,
            syncedAt: now,
            details
        };
    })();

    try {
        return await syncInFlight;
    } finally {
        syncInFlight = null;
    }
}

export function getRgpvPyqsAndSyncStatus({ branch = "All", semester = "All", q = "" } = {}) {
    ensureRgpvPyqsSeeded();
    const db = getDb();

    const rows = db.prepare("SELECT * FROM rgpv_pyqs ORDER BY branch ASC, semester ASC, subject_code ASC").all();
    const cleanQ = String(q || "").trim().toLowerCase();

    const pyqs = rows
        .map((r) => {
            const unitTopics = JSON.parse(r.unit_topics_json || "[]");
            const importantQuestions = JSON.parse(r.important_questions_json || "[]");
            let qaPairs = [];
            try {
                qaPairs = JSON.parse(r.qa_pairs_json || "[]");
            } catch {
                qaPairs = [];
            }
            if (!qaPairs.length && importantQuestions.length) {
                qaPairs = importantQuestions.map((qText) => ({
                    question: qText,
                    marks: "7 Marks",
                    session: r.exam_sessions || "RGPV Archive",
                    answer: buildFallbackAnswerForQuestion(qText, r.subject_code, r.subject_name, unitTopics)
                }));
            }
            return {
                ...r,
                unitTopics,
                importantQuestions,
                qaPairs
            };
        })
        .filter((p) => {
            if (branch && branch !== "All" && p.branch !== branch) return false;
            if (semester && semester !== "All" && p.semester !== semester) return false;
            if (cleanQ) {
                const hay = `${p.subject_code} ${p.subject_name} ${p.branch} ${p.semester} ${p.unit_topics_json} ${p.important_questions_json} ${p.qa_pairs_json} ${p.gemini_summary}`.toLowerCase();
                if (!hay.includes(cleanQ)) return false;
            }
            return true;
        });

    const latestSync = db.prepare("SELECT * FROM rgpv_sync_logs ORDER BY synced_at DESC LIMIT 1").get() || null;

    return {
        pyqs,
        branches: ["All", ...new Set(["All First Year", "CSE", "IT", "AIML", "ECE", "Electrical", "Mechanical", "Civil", ...rows.map((r) => r.branch)])],
        semesters: ["All", "Semester 1", "Semester 2", "Semester 3", "Semester 4", "Semester 5", "Semester 6", "Semester 7", "Semester 8"],
        officialLinks: {
            home: RGPV_HOME_URL,
            schemeAndSyllabus: RGPV_SCHEME_URL,
            timeTable: RGPV_TIMETABLE_URL,
            examination: RGPV_EXAM_URL
        },
        latestSync
    };
}

export async function analyzeAndGenerateRgpvPyqs({ branch = "CSE", semester = "Semester 4", subjectCode = "", subjectName = "", forceRefresh = false } = {}) {
    ensureRgpvPyqsSeeded();
    const db = getDb();

    const cleanBranch = String(branch || "CSE").trim();
    const cleanSem = String(semester || "Semester 4").trim();
    const cleanCode = String(subjectCode || "").trim().toUpperCase();
    const cleanName = String(subjectName || "").trim();

    if (!cleanCode && !cleanName) {
        const err = new Error("Please enter a Subject Code (e.g. CS-501) or Subject Name.");
        err.statusCode = 400;
        throw err;
    }

    // Check existing record unless forced refresh
    const existingRows = db.prepare("SELECT * FROM rgpv_pyqs WHERE branch = ? AND semester = ?").all(cleanBranch, cleanSem);
    const matched = existingRows.find((r) => {
        if (cleanCode && r.subject_code.toUpperCase() === cleanCode) return true;
        if (cleanName && r.subject_name.toLowerCase().includes(cleanName.toLowerCase())) return true;
        return false;
    });

    if (matched && !forceRefresh) {
        const existingQa = JSON.parse(matched.qa_pairs_json || "[]");
        if (existingQa.length >= 3 && matched.gemini_summary) {
            return {
                pyq: {
                    ...matched,
                    unitTopics: JSON.parse(matched.unit_topics_json || "[]"),
                    importantQuestions: JSON.parse(matched.important_questions_json || "[]"),
                    qaPairs: existingQa
                },
                fromCache: true,
                geminiUsed: false
            };
        }
    }

    const now = new Date().toISOString();
    let finalCode = cleanCode || matched?.subject_code || "RGPV-SUB";
    let finalName = cleanName || matched?.subject_name || `RGPV ${finalCode} Subject`;
    let unitTopics = matched ? JSON.parse(matched.unit_topics_json || "[]") : [];
    let geminiSummary = matched?.gemini_summary || "";
    let qaPairs = matched ? JSON.parse(matched.qa_pairs_json || "[]") : [];
    let geminiUsed = false;

    if (ENV.GEMINI_API_KEY) {
        try {
            const prompt = `You are an expert RGPV (Rajiv Gandhi Proudyogiki Vishwavidyalaya), Bhopal university examination analyst helping JNCT Bhopal engineering students.
Analyze the RGPV B.Tech / CBCS AICTE scheme and previous year question trends for:
- Branch: ${cleanBranch}
- Semester: ${cleanSem}
- Subject Code: ${finalCode || "Infer exact official RGPV subject code if omitted"}
- Subject Name: ${finalName || "Infer exact official RGPV subject title from code"}

Return ONLY a valid JSON object (no markdown fences) with these exact fields:
{
  "subjectCode": "exact uppercase RGPV code e.g. CS-501",
  "subjectName": "exact subject title",
  "examSessions": "Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023",
  "examTrendSummary": "2-3 sentence plain-text analysis of recurring RGPV question patterns and unit weightage",
  "unitTopics": ["Unit 1 topic...", "Unit 2 topic...", "Unit 3 topic...", "Unit 4 topic...", "Unit 5 topic..."],
  "qaPairs": [
    {
      "question": "Realistic high-frequency RGPV exam question covering core syllabus (include marks like (7 Marks))",
      "marks": "7 Marks",
      "session": "RGPV Pattern (2023-2025)",
      "answer": "Complete, clear, step-by-step exam-ready student answer outline with formulas/algorithm steps and key definitions in plain text (4-7 lines)"
    }
  ]
}
Include 5 high-yield qaPairs covering all 5 units.
CRITICAL RULE: Return plain text values ONLY — NEVER use **, *, #, or backticks anywhere inside any field.`;

            const response = await ai.models.generateContent({
                model: ENV.GEMINI_MODEL,
                contents: prompt,
                config: { temperature: 0.3 }
            });
            const rawText = String(response?.text || "").trim();
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                finalCode = cleanPlainString(parsed.subjectCode || finalCode).toUpperCase();
                finalName = cleanPlainString(parsed.subjectName || finalName);
                geminiSummary = cleanPlainString(parsed.examTrendSummary || geminiSummary);
                if (Array.isArray(parsed.unitTopics) && parsed.unitTopics.length) {
                    unitTopics = parsed.unitTopics.map((u) => cleanPlainString(u)).filter(Boolean).slice(0, 6);
                }
                if (Array.isArray(parsed.qaPairs) && parsed.qaPairs.length) {
                    qaPairs = parsed.qaPairs
                        .map((item) => ({
                            question: cleanPlainString(item.question),
                            marks: cleanPlainString(item.marks || "7 Marks"),
                            session: cleanPlainString(item.session || "RGPV Pattern (2023-2025)"),
                            answer: cleanPlainString(item.answer)
                        }))
                        .filter((item) => item.question && item.answer)
                        .slice(0, 6);
                }
                geminiUsed = true;
            }
        } catch {
            // Fall through cleanly to deterministic fallback if Gemini is rate-limited/unavailable
        }
    }

    if (!qaPairs.length) {
        const fallbackQ = `Explain the core principles, mathematical formulation/architecture, and engineering applications of ${finalCode} (${finalName}) for ${cleanBranch} ${cleanSem} (7 Marks).`;
        qaPairs = [
            {
                question: fallbackQ,
                marks: "7 Marks",
                session: "RGPV Syllabus Pattern",
                answer: buildFallbackAnswerForQuestion(fallbackQ, finalCode, finalName, unitTopics)
            }
        ];
    }
    if (!geminiSummary) {
        geminiSummary = `Structured RGPV ${cleanBranch} (${cleanSem}) ${finalCode} ${finalName} syllabus & PYQ practice set. Verify official PDF circular on rgpv.ac.in.`;
    }

    const importantQuestions = qaPairs.map((q) => q.question);
    const id = matched?.id || `pyq-${deterministicHash12(`${cleanBranch}:${cleanSem}:${finalCode}:${finalName}`)}`;

    if (matched) {
        db.prepare(`
            UPDATE rgpv_pyqs
            SET subject_code = ?, subject_name = ?, unit_topics_json = ?, important_questions_json = ?,
                qa_pairs_json = ?, gemini_summary = ?, source_type = ?, last_synced_at = ?
            WHERE id = ?
        `).run(
            finalCode,
            finalName,
            JSON.stringify(unitTopics),
            JSON.stringify(importantQuestions),
            JSON.stringify(qaPairs),
            geminiSummary,
            geminiUsed ? "RGPV Syllabus Scheme + Gemini AI Analyzed PYQ Q&A" : matched.source_type,
            now,
            id
        );
    } else {
        db.prepare(`
            INSERT INTO rgpv_pyqs (
                id, branch, semester, subject_code, subject_name, exam_sessions,
                unit_topics_json, important_questions_json, qa_pairs_json, rgpv_scheme_url,
                gemini_summary, source_type, last_synced_at
            ) VALUES (?, ?, ?, ?, ?, 'Dec 2025, Jun 2025, Dec 2024, Jun 2024, Dec 2023', ?, ?, ?, ?, ?, ?, ?)
        `).run(
            id,
            cleanBranch,
            cleanSem,
            finalCode,
            finalName,
            JSON.stringify(unitTopics),
            JSON.stringify(importantQuestions),
            JSON.stringify(qaPairs),
            RGPV_SCHEME_URL,
            geminiSummary,
            geminiUsed ? "RGPV Syllabus Scheme + Gemini AI Analyzed PYQ Q&A" : "RGPV Official Syllabus Scheme + Practice Q&A",
            now
        );
    }

    db.prepare(`
        INSERT INTO rgpv_sync_logs (
            id, trigger_source, fetched_notices_count, new_notices_count,
            pyqs_updated_count, gemini_used, status, details, synced_at
        ) VALUES (?, 'pyq_analyzer', 0, 0, 1, ?, 'Synced', ?, ?)
    `).run(
        `rsyn-${crypto.randomUUID().slice(0, 8)}`,
        geminiUsed ? 1 : 0,
        `Analyzed RGPV PYQ Q&A for ${finalCode} (${finalName}, ${cleanBranch} ${cleanSem})`,
        now
    );

    const saved = db.prepare("SELECT * FROM rgpv_pyqs WHERE id = ?").get(id);
    return {
        pyq: {
            ...saved,
            unitTopics: JSON.parse(saved.unit_topics_json || "[]"),
            importantQuestions: JSON.parse(saved.important_questions_json || "[]"),
            qaPairs: JSON.parse(saved.qa_pairs_json || "[]")
        },
        fromCache: false,
        geminiUsed
    };
}

export async function syncBatchRgpvPyqsWithGemini({ branch = "All", semester = "All" } = {}) {
    ensureRgpvPyqsSeeded();
    const db = getDb();
    let targets = db.prepare("SELECT * FROM rgpv_pyqs").all();
    if (branch && branch !== "All") targets = targets.filter((t) => t.branch === branch);
    if (semester && semester !== "All") targets = targets.filter((t) => t.semester === semester);
    targets = targets.slice(0, 3);

    let updatedCount = 0;
    let geminiUsed = false;
    for (const row of targets) {
        const res = await analyzeAndGenerateRgpvPyqs({
            branch: row.branch,
            semester: row.semester,
            subjectCode: row.subject_code,
            subjectName: row.subject_name,
            forceRefresh: true
        });
        updatedCount += 1;
        if (res.geminiUsed) geminiUsed = true;
    }

    return {
        updatedCount,
        geminiUsed,
        syncedAt: new Date().toISOString()
    };
}

export function createRgpvPyqEntry({
    branch,
    semester,
    subjectCode,
    subjectName,
    examSessions = "Dec 2025, Jun 2025, Dec 2024",
    rgpvSchemeUrl = RGPV_SCHEME_URL,
    importantQuestions = [],
    qaPairs = []
}) {
    const db = getDb();
    const id = `pyq-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const qList = Array.isArray(importantQuestions) ? importantQuestions : [];
    const pairs = Array.isArray(qaPairs) && qaPairs.length
        ? qaPairs
        : qList.map((qText) => ({
              question: qText,
              marks: "7 Marks",
              session: examSessions,
              answer: buildFallbackAnswerForQuestion(qText, subjectCode, subjectName, [])
          }));

    db.prepare(`
        INSERT INTO rgpv_pyqs (
            id, branch, semester, subject_code, subject_name, exam_sessions,
            unit_topics_json, important_questions_json, qa_pairs_json, rgpv_scheme_url, gemini_summary,
            source_type, last_synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, '', 'RGPV Faculty / Admin Archive', ?)
    `).run(
        id,
        String(branch).trim(),
        String(semester).trim(),
        String(subjectCode).trim().toUpperCase(),
        String(subjectName).trim(),
        String(examSessions).trim(),
        JSON.stringify(qList),
        JSON.stringify(pairs),
        String(rgpvSchemeUrl || RGPV_SCHEME_URL).trim(),
        now
    );

    return id;
}

let autoSyncTimer = null;

export function startRgpvAutoSyncScheduler() {
    if (autoSyncTimer) return;
    ensureRgpvPyqsSeeded();

    // Non-blocking initial live RGPV check shortly after boot
    setTimeout(() => {
        syncRgpvLiveUpdates({ triggerSource: "startup_auto" }).catch(() => {});
    }, 3500);

    // Periodic automatic live check every 30 minutes
    autoSyncTimer = setInterval(() => {
        syncRgpvLiveUpdates({ triggerSource: "interval_30m" }).catch(() => {});
    }, 30 * 60 * 1000);
    autoSyncTimer.unref?.();
}
