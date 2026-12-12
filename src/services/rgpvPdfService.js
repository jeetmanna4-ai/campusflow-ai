import crypto from "crypto";
import { getDb } from "../db/database.js";
import { generateStructuredJsonWithGemini } from "./geminiService.js";
import { buildRgpvQuestionPaperPdf } from "../utils/pdfGenerator.js";

const SEEDED_PYQ_PAPERS = [
    {
        id: "pyqpdf-cs303-2024",
        branch: "CSE",
        semester: "Semester 3",
        subjectCode: "CS-303",
        subjectName: "Data Structures",
        examYear: 2024,
        examSession: "Dec 2024",
        title: "RGPV CS-303 Data Structures Question Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Explain asymptotic notations (Big-O, Omega, Theta) and derive time complexity of recursive binary search.", answer: "Define tight upper, lower, and tight bounds. Binary search satisfies T(n) = T(n/2) + c, resolving to O(log n)." },
            { unit: "Unit 2", marks: "7 Marks", question: "Convert infix expression (A+B)*C-(D/E^F) into postfix notation using a stack and show stack contents at each step.", answer: "Apply operator precedence (^ > */ > +-) to yield AB+C*DEF^/-." },
            { unit: "Unit 3", marks: "7 Marks", question: "Write an algorithm to insert and delete a node in a doubly linked list and analyze boundary conditions.", answer: "Update prev/next pointers for head, middle, and tail cases cleanly in O(1) once node pointer is known." },
            { unit: "Unit 4", marks: "7 Marks", question: "Construct an AVL tree by inserting keys 25, 15, 35, 10, 20, 5 and show LL/LR rotations clearly.", answer: "Inserting 5 creates imbalance at 25/15; apply right rotation (LL) to restore balance factor in {-1,0,1}." },
            { unit: "Unit 5", marks: "7 Marks", question: "Explain BFS and DFS graph traversal algorithms and construct a Minimum Spanning Tree using Kruskal's algorithm.", answer: "Sort edges by weight and add via Union-Find without forming cycles." }
        ]
    },
    {
        id: "pyqpdf-cs402-2024",
        branch: "CSE",
        semester: "Semester 4",
        subjectCode: "CS-402",
        subjectName: "Analysis & Design of Algorithms",
        examYear: 2024,
        examSession: "May 2024",
        title: "RGPV CS-402 Analysis & Design of Algorithms Question Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "State Master Theorem and solve recurrence T(n) = 4T(n/2) + n^2 log n.", answer: "n^(log_2 4) = n^2, Case 2 extended applies: Theta(n^2 log^2 n)." },
            { unit: "Unit 2", marks: "7 Marks", question: "Apply Strassen's matrix multiplication method and explain how it reduces complexity from O(n^3) to O(n^2.81).", answer: "Uses 7 recursive sub-matrix products instead of 8." },
            { unit: "Unit 3", marks: "7 Marks", question: "Solve 0/1 Knapsack problem using Dynamic Programming for capacity W=8, weights [2,3,4,5], profits [3,4,5,6].", answer: "Construct DP table DP[i][w] = max(DP[i-1][w], p_i + DP[i-1][w-w_i]) giving optimal profit 10." },
            { unit: "Unit 4", marks: "7 Marks", question: "Compare Dijkstra's and Bellman-Ford shortest path algorithms and run Bellman-Ford on a weighted directed graph.", answer: "Dijkstra handles non-negative weights in O((V+E)log V); Bellman-Ford relaxes all edges V-1 times in O(VE)." },
            { unit: "Unit 5", marks: "7 Marks", question: "Define P, NP, NP-Complete, and NP-Hard problems with examples such as SAT, TSP, and Vertex Cover.", answer: "Explain polynomial-time verification and Cook-Levin reduction chain." }
        ]
    },
    {
        id: "pyqpdf-cs502-2023",
        branch: "CSE",
        semester: "Semester 5",
        subjectCode: "CS-502",
        subjectName: "Database Management Systems",
        examYear: 2023,
        examSession: "Dec 2023",
        title: "RGPV CS-502 Database Management Systems Question Paper (2023)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Draw an ER diagram for a University Campus Management System and map entity sets and M:N relationships to relational tables.", answer: "Show strong/weak entities, key attributes, cardinality ratios, and junction tables." },
            { unit: "Unit 2", marks: "7 Marks", question: "Given R(A,B,C,D,E) with FDs A->BC, CD->E, B->D, E->A, find all candidate keys and normalize up to BCNF.", answer: "Check attribute closures; decompose violating FDs preserving lossless join." },
            { unit: "Unit 3", marks: "7 Marks", question: "Explain ACID properties and draw transaction state transition diagram.", answer: "Active -> Partially Committed -> Committed, or Failed -> Aborted." },
            { unit: "Unit 4", marks: "7 Marks", question: "Test a concurrent schedule for conflict serializability using a precedence graph and explain Strict 2PL.", answer: "Acyclic precedence graph guarantees conflict serializability; Strict 2PL holds exclusive locks until commit." }
        ]
    },
    {
        id: "pyqpdf-cs405-2023",
        branch: "CSE",
        semester: "Semester 4",
        subjectCode: "CS-405",
        subjectName: "Operating Systems",
        examYear: 2023,
        examSession: "May 2023",
        title: "RGPV CS-405 Operating Systems Question Paper (2023)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Compare FCFS, SJF (Preemptive), and Round Robin (quantum=2) scheduling and compute average waiting time.", answer: "Draw Gantt charts carefully and subtract arrival + burst times." },
            { unit: "Unit 2", marks: "7 Marks", question: "Solve Dining Philosophers synchronization problem using semaphores or monitors without deadlock.", answer: "Break circular wait by enforcing asymmetric fork pickup order." },
            { unit: "Unit 3", marks: "7 Marks", question: "Explain Banker's algorithm for deadlock avoidance with Need = Max - Allocation matrix check.", answer: "Find safe execution sequence satisfying Need_i <= Work." },
            { unit: "Unit 4", marks: "7 Marks", question: "Calculate page faults for reference string 7,0,1,2,0,3,0,4,2,3 using LRU and Optimal with 3 frames.", answer: "Trace frame contents cleanly; Optimal yields minimum page faults." }
        ]
    },
    {
        id: "pyqpdf-it501-2024",
        branch: "IT",
        semester: "Semester 5",
        subjectCode: "IT-501",
        subjectName: "Computer Networks & Web Engineering",
        examYear: 2024,
        examSession: "Dec 2024",
        title: "RGPV IT-501 Computer Networks Question Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Compare OSI 7-layer model with TCP/IP protocol suite and explain encapsulation across layers.", answer: "Contrast Application, Transport, Network, Data Link, Physical layers." },
            { unit: "Unit 2", marks: "7 Marks", question: "Explain CRC error detection with generator polynomial G(x) = x^3 + x + 1 for data 110101.", answer: "Append 3 zeros, perform modulo-2 division, transmit dividend + remainder." },
            { unit: "Unit 3", marks: "7 Marks", question: "Given network 192.168.10.0/24, divide into 4 subnets and specify subnet mask, range, and broadcast addresses.", answer: "/26 mask (255.255.255.192), block size 64, 62 usable hosts per subnet." },
            { unit: "Unit 4", marks: "7 Marks", question: "Describe TCP 3-way handshake, congestion window slow start, and AIMD.", answer: "SYN -> SYN-ACK -> ACK; cwnd doubles until ssthresh then increments linearly." }
        ]
    },
    {
        id: "pyqpdf-al501-2024",
        branch: "AIML",
        semester: "Semester 5",
        subjectCode: "AL-501",
        subjectName: "Machine Learning",
        examYear: 2024,
        examSession: "Dec 2024",
        title: "RGPV AL-501 Machine Learning Question Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Explain Bias-Variance tradeoff and derive normal equation for Linear Regression.", answer: "theta = (X^T X)^(-1) X^T y; high bias underfits, high variance overfits." },
            { unit: "Unit 2", marks: "7 Marks", question: "Derive Decision Tree splitting using Information Gain and Gini Impurity with an example.", answer: "H(S) = -Sum(p_i log2 p_i); pick attribute maximizing Information Gain." },
            { unit: "Unit 3", marks: "7 Marks", question: "Explain Support Vector Machines (SVM), margin maximization, and kernel trick (RBF/Polynomial).", answer: "Maximize 2/||w|| subject to y_i(w.x_i + b) >= 1." },
            { unit: "Unit 4", marks: "7 Marks", question: "Describe K-Means clustering algorithm and Principal Component Analysis (PCA) dimensionality reduction.", answer: "PCA projects onto top k eigenvectors of covariance matrix." }
        ]
    },
    {
        id: "pyqpdf-ec502-2023",
        branch: "ECE",
        semester: "Semester 5",
        subjectCode: "EC-502",
        subjectName: "Digital Signal Processing",
        examYear: 2023,
        examSession: "Dec 2023",
        title: "RGPV EC-502 Digital Signal Processing Question Paper (2023)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Compute 4-point DFT of sequence x[n] = {1, 2, 0, 1} using twiddle factor matrix.", answer: "X[k] = Sum x[n] W_4^(nk) yields {4, 1-j, -2, 1+j}." },
            { unit: "Unit 2", marks: "7 Marks", question: "Draw Radix-2 DIT-FFT butterfly flow graph for N=8 points and explain computational savings.", answer: "Reduces complex multiplications from N^2 to (N/2) log2 N." },
            { unit: "Unit 3", marks: "7 Marks", question: "Design an IIR Butterworth low-pass filter using Bilinear Transformation method.", answer: "Pre-warp cutoff frequency Omega = (2/T) tan(omega/2) and apply s = (2/T)(1-z^-1)/(1+z^-1)." }
        ]
    },
    {
        id: "pyqpdf-me402-2022",
        branch: "Mechanical",
        semester: "Semester 4",
        subjectCode: "ME-402",
        subjectName: "Strength of Materials",
        examYear: 2022,
        examSession: "May 2022",
        title: "RGPV ME-402 Strength of Materials Question Paper (2022)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Derive relation between Young's modulus E, Shear modulus G, and Bulk modulus K.", answer: "E = 2G(1 + nu) = 3K(1 - 2nu) -> E = 9KG/(3K + G)." },
            { unit: "Unit 2", marks: "7 Marks", question: "Draw SFD and BMD for a simply supported beam carrying central point load and uniform UDL.", answer: "Locate maximum bending moment at mid-span where shear equals zero." },
            { unit: "Unit 3", marks: "7 Marks", question: "Derive pure torsion equation T/J = tau/r = G*theta/L for circular shafts.", answer: "State assumptions of uniform circular section and linear shear strain." }
        ]
    },
    {
        id: "pyqpdf-ce402-2022",
        branch: "Civil",
        semester: "Semester 4",
        subjectCode: "CE-402",
        subjectName: "Structural Analysis I",
        examYear: 2022,
        examSession: "Dec 2022",
        title: "RGPV CE-402 Structural Analysis I Question Paper (2022)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Calculate static and kinematic indeterminacy for plane trusses and rigid-jointed frames.", answer: "For plane truss: D_s = (m + r) - 2j." },
            { unit: "Unit 2", marks: "7 Marks", question: "Analyze a continuous beam using Clapeyron's Three Moment Theorem.", answer: "Apply M_A L_1 + 2 M_B (L_1 + L_2) + M_C L_2 = -6(A_1 x_1/L_1 + A_2 x_2/L_2)." },
            { unit: "Unit 3", marks: "7 Marks", question: "Draw Influence Line Diagrams (ILD) for reaction and bending moment in a simply supported beam.", answer: "Compute peak ordinate at load position x = a." }
        ]
    },
    {
        id: "pyqpdf-ee401-2023",
        branch: "Electrical",
        semester: "Semester 4",
        subjectCode: "EE-401",
        subjectName: "Electrical Machines I",
        examYear: 2023,
        examSession: "Dec 2023",
        title: "RGPV EE-401 Electrical Machines I Question Paper (2023)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Derive EMF equation of a single-phase transformer and explain OC & SC tests.", answer: "E = 4.44 * f * N * Phi_m; OC finds core loss, SC finds copper loss." },
            { unit: "Unit 2", marks: "7 Marks", question: "Explain speed control methods and torque-armature current characteristics of DC shunt & series motors.", answer: "N proportional to (V - IaRa)/Phi." }
        ]
    },
    {
        id: "pyqpdf-bt102-2024",
        branch: "All First Year",
        semester: "Semester 1",
        subjectCode: "BT-102",
        subjectName: "Engineering Mathematics I",
        examYear: 2024,
        examSession: "Dec 2024",
        title: "RGPV BT-102 Engineering Mathematics I Question Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "State Rolle's and Lagrange's Mean Value Theorems and verify f(x) = x(x-1)(x-2) on [0, 1/2].", answer: "Verify continuity, differentiability, and solve f'(c) = (f(b)-f(a))/(b-a)." },
            { unit: "Unit 2", marks: "7 Marks", question: "Expand sin(x) using Maclaurin's series and evaluate partial derivatives using Euler's theorem.", answer: "x - x^3/3! + x^5/5! - ..." },
            { unit: "Unit 3", marks: "7 Marks", question: "Find eigenvalues and eigenvectors of a 3x3 symmetric matrix and verify Cayley-Hamilton theorem.", answer: "Solve |A - lambda I| = 0." }
        ]
    },
    {
        id: "pyqpdf-bt202-2021",
        branch: "All First Year",
        semester: "Semester 2",
        subjectCode: "BT-202",
        subjectName: "Engineering Mathematics II",
        examYear: 2021,
        examSession: "Jun 2021",
        title: "RGPV BT-202 Engineering Mathematics II Question Paper (2021)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Solve (D^2 - 4D + 4)y = e^(2x) + sin(2x) using CF and PI method.", answer: "CF = (c1 + c2*x)e^(2x); PI handles repeated root via x^2/2!." },
            { unit: "Unit 2", marks: "7 Marks", question: "Find Laplace transform of t*sin(at) and solve ODE using Laplace transforms.", answer: "Use L{t f(t)} = -d/ds F(s)." },
            { unit: "Unit 3", marks: "7 Marks", question: "Verify Gauss Divergence theorem for F = x^2 i + y^2 j + z^2 k over unit cube.", answer: "Evaluate triple integral of div(F) = 2(x+y+z) over [0,1]^3." }
        ]
    },
    {
        id: "pyqpdf-cs501-2024",
        branch: "CSE",
        semester: "Semester 5",
        subjectCode: "CS-501",
        subjectName: "Theory of Computation",
        examYear: 2024,
        examSession: "Dec 2024",
        title: "RGPV CS-501 Theory of Computation Question Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Convert an NFA with epsilon-moves into an equivalent minimal DFA and prove language equivalence.", answer: "Compute epsilon-closure for each state subset, construct transition table, and minimize reachable states." },
            { unit: "Unit 2", marks: "7 Marks", question: "State Pumping Lemma for regular languages and prove L = {a^p | p is prime} is not regular.", answer: "Assume regular with pumping length n; pump string into composite length exponent to derive contradiction." },
            { unit: "Unit 3", marks: "7 Marks", question: "Convert a Context-Free Grammar (CFG) into Chomsky Normal Form (CNF) step by step.", answer: "Eliminate epsilon, unit, and useless productions, then factor terminals and chains > 2." },
            { unit: "Unit 4", marks: "7 Marks", question: "Design a Pushdown Automaton (PDA) accepting L = {w c w^R | w in {a,b}*} and trace acceptance.", answer: "Push symbols before 'c', switch state on 'c', and pop matching symbols after 'c'." },
            { unit: "Unit 5", marks: "7 Marks", question: "Design a Turing Machine accepting balanced strings {0^n 1^n | n >= 1} and discuss halting & decidability.", answer: "Mark matched 0 with X and 1 with Y iteratively until tape empties." }
        ]
    },
    {
        id: "pyqpdf-cs404-2024",
        branch: "CSE",
        semester: "Semester 4",
        subjectCode: "CS-404",
        subjectName: "Computer Organization & Architecture",
        examYear: 2024,
        examSession: "May 2024",
        title: "RGPV CS-404 Computer Organization & Architecture Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Explain IEEE 754 single-precision floating-point representation with sign, exponent bias 127, and mantissa.", answer: "Show normalization (-1)^S * 1.M * 2^(E-127) cleanly with an example." },
            { unit: "Unit 2", marks: "7 Marks", question: "Compare hardwired vs microprogrammed control units and explain Booth's multiplication algorithm.", answer: "Booth encodes signed binary strings cleanly via bit-pair recoding." },
            { unit: "Unit 3", marks: "7 Marks", question: "Design a 4-way set-associative cache mapping scheme and calculate tag, index, and offset bits.", answer: "Split physical address into Tag | Set Index | Block Offset." },
            { unit: "Unit 4", marks: "7 Marks", question: "Explain 5-stage instruction pipelining and hazards (structural, data, control) with forwarding.", answer: "IF -> ID -> EX -> MEM -> WB with operand bypassing and branch prediction." }
        ]
    },
    {
        id: "pyqpdf-cs601-2023",
        branch: "CSE",
        semester: "Semester 6",
        subjectCode: "CS-601",
        subjectName: "Machine Learning",
        examYear: 2023,
        examSession: "Dec 2023",
        title: "RGPV CS-601 Machine Learning Question Paper (2023)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Differentiate supervised, unsupervised, and reinforcement learning with gradient descent derivation.", answer: "Update weights w := w - alpha * grad(J(w)) cleanly." },
            { unit: "Unit 2", marks: "7 Marks", question: "Explain Naive Bayes classifier with Laplace smoothing on a text classification example.", answer: "Apply Bayes rule with conditional feature independence assumption." },
            { unit: "Unit 3", marks: "7 Marks", question: "Explain Random Forest bagging vs AdaBoost boosting and evaluate Confusion Matrix metrics (Precision, Recall, F1).", answer: "Bagging reduces variance via parallel trees; boosting reduces bias sequentially." }
        ]
    },
    {
        id: "pyqpdf-bt101-2024",
        branch: "All First Year",
        semester: "Semester 1",
        subjectCode: "BT-101",
        subjectName: "Engineering Chemistry",
        examYear: 2024,
        examSession: "Dec 2024",
        title: "RGPV BT-101 Engineering Chemistry Question Paper (2024)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Explain EDTA complexometric titration method for determining temporary and permanent water hardness.", answer: "Use EBT indicator at pH 10 buffer; express hardness in ppm CaCO3 equivalents." },
            { unit: "Unit 2", marks: "7 Marks", question: "Explain boiler troubles (scale, sludge, priming, foaming) and Zeolite/Ion-exchange softening process.", answer: "Ion-exchange removes both cations and anions via H+ and OH- resins." },
            { unit: "Unit 3", marks: "7 Marks", question: "Describe electrochemical corrosion mechanism and cathodic protection techniques.", answer: "Sacrificial anode (Mg/Zn) and impressed current systems." }
        ]
    },
    {
        id: "pyqpdf-bt201-2023",
        branch: "All First Year",
        semester: "Semester 2",
        subjectCode: "BT-201",
        subjectName: "Engineering Physics",
        examYear: 2023,
        examSession: "Jun 2023",
        title: "RGPV BT-201 Engineering Physics Question Paper (2023)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Derive expression for Newton's rings diameters in reflected light and determination of wavelength.", answer: "D_n^2 = 4 n lambda R for dark rings in air film." },
            { unit: "Unit 2", marks: "7 Marks", question: "Explain population inversion, stimulated emission, and working of He-Ne Laser with energy level diagram.", answer: "Helium atoms pump Neon atoms to metastable 3s/2s levels via resonant transfer." },
            { unit: "Unit 3", marks: "7 Marks", question: "Derive Acceptance Angle and Numerical Aperture (NA) of a step-index optical fiber.", answer: "NA = sqrt(n1^2 - n2^2) = sin(theta_a)." }
        ]
    },
    {
        id: "pyqpdf-bt104-2023",
        branch: "All First Year",
        semester: "Semester 1",
        subjectCode: "BT-104",
        subjectName: "Basic Electrical & Electronics Engineering",
        examYear: 2023,
        examSession: "Dec 2023",
        title: "RGPV BT-104 Basic Electrical & Electronics Paper (2023)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "State and prove Thevenin's theorem and find current in a load resistor across terminals A-B.", answer: "Find open-circuit V_th and short-source equivalent R_th." },
            { unit: "Unit 2", marks: "7 Marks", question: "Derive relation between line and phase voltages/currents in balanced 3-phase Star and Delta connections.", answer: "Star: V_L = sqrt(3)*V_ph; Delta: I_L = sqrt(3)*I_ph." },
            { unit: "Unit 3", marks: "7 Marks", question: "Simplify boolean expression F(A,B,C,D) = Sum m(0,1,2,5,8,9,10) using K-Map and realize using NAND gates.", answer: "Minimize quads and pairs cleanly." }
        ]
    },
    {
        id: "pyqpdf-bt205-2022",
        branch: "All First Year",
        semester: "Semester 2",
        subjectCode: "BT-205",
        subjectName: "Basic Computer Engineering",
        examYear: 2022,
        examSession: "Jun 2022",
        title: "RGPV BT-205 Basic Computer Engineering Paper (2022)",
        sourceType: "RGPV Syllabus Pattern Practice PDF",
        questions: [
            { unit: "Unit 1", marks: "7 Marks", question: "Explain memory hierarchy (Registers, Cache, RAM, Secondary) and Von Neumann architecture.", answer: "Contrast speed, cost per bit, and capacity across hierarchy tiers." },
            { unit: "Unit 2", marks: "7 Marks", question: "Explain Object-Oriented Programming concepts: encapsulation, inheritance, polymorphism, abstraction in C++.", answer: "Provide concise C++ class example with virtual function overriding." },
            { unit: "Unit 3", marks: "7 Marks", question: "Describe DBMS vs File System advantages and TCP/IP vs OSI layer responsibilities.", answer: "DBMS enforces ACID, schema constraints, and concurrent transactions." }
        ]
    }
];

export function ensurePyqPdfsSeeded(db = getDb()) {
    const cnt = db.prepare("SELECT COUNT(*) AS c FROM rgpv_pyq_pdfs").get()?.c || 0;
    if (cnt >= SEEDED_PYQ_PAPERS.length) return;

    const now = new Date().toISOString();
    const stmt = db.prepare(`
        INSERT OR IGNORE INTO rgpv_pyq_pdfs (
            id, branch, semester, subject_code, subject_name, exam_year, exam_session,
            title, source_type, questions_json, pdf_base64, uploaded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'System', ?)
    `);

    for (const p of SEEDED_PYQ_PAPERS) {
        stmt.run(
            p.id,
            p.branch,
            p.semester,
            p.subjectCode,
            p.subjectName,
            p.examYear,
            p.examSession,
            p.title,
            p.sourceType,
            JSON.stringify(p.questions),
            now
        );
    }
}

export function listRgpvPyqPdfs({ branch = "All", semester = "All", year = "All", q = "" } = {}) {
    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const rows = db
        .prepare(`
            SELECT id, branch, semester, subject_code, subject_name, exam_year, exam_session,
                   title, source_type, questions_json, uploaded_by, created_at,
                   CASE WHEN length(pdf_base64) > 0 THEN 1 ELSE 0 END AS has_uploaded_pdf
            FROM rgpv_pyq_pdfs
            ORDER BY exam_year DESC, branch ASC, semester ASC, subject_code ASC
        `)
        .all();

    const qLower = String(q || "").trim().toLowerCase();
    const bVal = String(branch || "All").trim();
    const sVal = String(semester || "All").trim();
    const yNum = year && year !== "All" ? Number(year) : null;

    const filtered = rows
        .map((r) => {
            let questions = [];
            try {
                questions = JSON.parse(r.questions_json || "[]");
            } catch {
                questions = [];
            }
            return {
                id: r.id,
                branch: r.branch,
                semester: r.semester,
                subject_code: r.subject_code,
                subject_name: r.subject_name,
                exam_year: r.exam_year,
                exam_session: r.exam_session,
                title: r.title,
                source_type: r.source_type,
                uploaded_by: r.uploaded_by,
                created_at: r.created_at,
                hasUploadedPdf: Boolean(r.has_uploaded_pdf),
                questionCount: questions.length,
                questions
            };
        })
        .filter((p) => {
            if (bVal !== "All" && p.branch !== bVal) return false;
            if (sVal !== "All" && p.semester !== sVal) return false;
            if (yNum && p.exam_year !== yNum) return false;
            if (qLower) {
                const hay = `${p.title} ${p.branch} ${p.semester} ${p.subject_code} ${p.subject_name} ${p.exam_year} ${p.exam_session}`.toLowerCase();
                if (!hay.includes(qLower)) return false;
            }
            return true;
        });

    return {
        branches: ["All", ...new Set(rows.map((r) => r.branch))],
        semesters: ["All", ...new Set(rows.map((r) => r.semester))],
        years: ["All", ...new Set(rows.map((r) => String(r.exam_year)))],
        pdfs: filtered
    };
}

export async function generatePyqPdfViaGemini({
    branch = "CSE",
    semester = "Semester 4",
    subjectCode = "",
    subjectName = "",
    examYear = 2024,
    uploadedBy = "Gemini AI"
} = {}) {
    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const cleanBranch = String(branch || "CSE").trim();
    const cleanSem = String(semester || "Semester 4").trim();
    const cleanCode = String(subjectCode || "").trim().toUpperCase() || "ENGG-PYQ";
    const cleanName = String(subjectName || "").trim() || `${cleanCode} (${cleanBranch})`;
    const yearInt = Math.min(2026, Math.max(2015, Number(examYear) || 2024));
    const examSession = `Dec ${yearInt}`;

    const systemInstruction = `
You are an academic RGPV B.Tech question paper formatter for JNCT College.
Generate an authentic RGPV-pattern Practice Question Paper (5 units, 7-mark questions with concise model solution outlines) tailored to the requested branch, semester, subject, and examination year.
Return strictly valid JSON:
{
  "subjectName": string,
  "questions": [
    { "unit": "Unit 1", "marks": "7 Marks", "question": string, "answer": string }
  ]
}
Provide 6 to 8 high-quality engineering questions across all 5 units. Clearly treat this as RGPV Syllabus Practice Paper without fabricating official paper serial numbers.
`.trim();

    const promptText = `Branch: ${cleanBranch}\nSemester: ${cleanSem}\nSubject Code: ${cleanCode}\nSubject Name: ${cleanName}\nTarget Exam Year: ${yearInt}`;

    let generated = null;
    let geminiUsed = false;
    try {
        generated = await generateStructuredJsonWithGemini({ systemInstruction, promptText, temperature: 0.2 });
        if (Array.isArray(generated?.questions) && generated.questions.length) {
            geminiUsed = true;
        }
    } catch {
        generated = null;
    }

    const finalSubjectName = generated?.subjectName?.trim() || cleanName;
    const questions =
        Array.isArray(generated?.questions) && generated.questions.length
            ? generated.questions.slice(0, 10).map((q, idx) => ({
                  unit: String(q?.unit || `Unit ${(idx % 5) + 1}`),
                  marks: String(q?.marks || "7 Marks"),
                  question: String(q?.question || ""),
                  answer: String(q?.answer || "")
              }))
            : [
                  { unit: "Unit 1", marks: "7 Marks", question: `Explain the fundamental concepts, definitions, and mathematical basis of ${finalSubjectName}.`, answer: `Outline core principles and key theorems from Unit 1 of ${cleanCode}.` },
                  { unit: "Unit 2", marks: "7 Marks", question: `Derive the standard equations and solve a typical engineering design problem in ${finalSubjectName}.`, answer: "Present step-by-step derivation with labeled assumptions and units." },
                  { unit: "Unit 3", marks: "7 Marks", question: `Compare primary methodologies used in ${finalSubjectName} with advantages, limitations, and real applications.`, answer: "Tabulate comparison metrics clearly for 7-mark evaluation." },
                  { unit: "Unit 4", marks: "7 Marks", question: `Write a structured algorithm / circuit / analytical procedure covered in Unit 4 of ${cleanCode}.`, answer: "Include neat diagram or pseudocode and time/efficiency analysis." },
                  { unit: "Unit 5", marks: "7 Marks", question: `Discuss advanced applications and recent engineering case studies related to ${finalSubjectName}.`, answer: "Connect Unit 5 syllabus topics to industry engineering workflows." }
              ];

    const id = `pyqpdf-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const title = `RGPV ${cleanCode} ${finalSubjectName} Paper (${yearInt})`;
    const sourceType = geminiUsed ? `Gemini AI RGPV Practice PDF (${yearInt})` : `RGPV Syllabus Pattern PDF (${yearInt})`;

    db.prepare(`
        INSERT INTO rgpv_pyq_pdfs (
            id, branch, semester, subject_code, subject_name, exam_year, exam_session,
            title, source_type, questions_json, pdf_base64, uploaded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
    `).run(
        id,
        cleanBranch,
        cleanSem,
        cleanCode,
        finalSubjectName,
        yearInt,
        examSession,
        title,
        sourceType,
        JSON.stringify(questions),
        uploadedBy,
        now
    );

    const created = listRgpvPyqPdfs({}).pdfs.find((p) => p.id === id);
    return { pdfRecord: created, geminiUsed };
}

export function saveUploadedPyqPdf({
    branch = "CSE",
    semester = "Semester 4",
    subjectCode,
    subjectName,
    examYear,
    examSession = "",
    title = "",
    fileBase64 = "",
    uploadedBy = "User"
} = {}) {
    if (!subjectCode || !subjectName || !examYear || !fileBase64) {
        throw new Error("Branch, semester, subject code, subject name, exam year, and PDF file are required.");
    }

    const stripped = String(fileBase64).replace(/^data:application\/pdf;base64,/i, "").trim();
    const buf = Buffer.from(stripped, "base64");
    if (buf.byteLength < 10 || buf.subarray(0, 5).toString("utf8") !== "%PDF-") {
        throw new Error("Invalid file format. Please upload a valid PDF (.pdf) document.");
    }
    if (buf.byteLength > 2.6 * 1024 * 1024) {
        throw new Error("PDF file size must be 2.5 MB or smaller for online cloud storage.");
    }

    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const yearInt = Math.min(2026, Math.max(2005, Number(examYear) || 2024));
    const cleanCode = String(subjectCode).trim().toUpperCase();
    const cleanName = String(subjectName).trim();
    const cleanSession = String(examSession || "").trim() || `Year ${yearInt}`;
    const cleanTitle = String(title || "").trim() || `RGPV ${cleanCode} ${cleanName} (${yearInt})`;
    const id = `pyqpdf-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO rgpv_pyq_pdfs (
            id, branch, semester, subject_code, subject_name, exam_year, exam_session,
            title, source_type, questions_json, pdf_base64, uploaded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?)
    `).run(
        id,
        String(branch).trim(),
        String(semester).trim(),
        cleanCode,
        cleanName,
        yearInt,
        cleanSession,
        cleanTitle,
        `Uploaded PYQ PDF (${yearInt})`,
        stripped,
        uploadedBy,
        now
    );

    return listRgpvPyqPdfs({}).pdfs.find((p) => p.id === id);
}

export function getPyqPdfBinaryById(id, { includeAnswers = false } = {}) {
    const db = getDb();
    ensurePyqPdfsSeeded(db);

    const row = db.prepare("SELECT * FROM rgpv_pyq_pdfs WHERE id = ?").get(id);
    if (!row) return null;

    const safeFileName = `RGPV-${String(row.subject_code || "PYQ").replace(/[^a-zA-Z0-9_-]/g, "")}-${row.exam_year}.pdf`;

    if (row.pdf_base64 && row.pdf_base64.length > 0) {
        return {
            filename: safeFileName,
            buffer: Buffer.from(row.pdf_base64, "base64"),
            record: row
        };
    }

    let questions = [];
    try {
        questions = JSON.parse(row.questions_json || "[]");
    } catch {
        questions = [];
    }

    const buffer = buildRgpvQuestionPaperPdf({
        title: row.title,
        branch: row.branch,
        semester: row.semester,
        subjectCode: row.subject_code,
        subjectName: row.subject_name,
        examYear: row.exam_year,
        examSession: row.exam_session,
        sourceType: row.source_type,
        questions,
        includeAnswers
    });

    return {
        filename: safeFileName,
        buffer,
        record: row
    };
}
