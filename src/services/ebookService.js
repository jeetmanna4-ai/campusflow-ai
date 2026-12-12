import crypto from "crypto";
import { getDb } from "../db/database.js";
import { generateStructuredJsonWithGemini } from "./geminiService.js";

const CURATED_EBOOKS = [
    {
        id: "eb-grewal-math",
        title: "Higher Engineering Mathematics",
        author: "B.S. Grewal",
        branch: "All Branches",
        subject: "Engineering Mathematics",
        edition: "44th Ed. Study Reader",
        isbn: "978-8193328491",
        pages: 1300,
        openUrl: "https://openlibrary.org/search?q=Higher+Engineering+Mathematics+B.S.+Grewal",
        summary: "Comprehensive RGPV reference covering differential calculus, matrices, differential equations, Laplace & Fourier transforms, vector calculus, and probability.",
        chapters: [
            { title: "Chapter 1: Matrices, Eigenvalues & Cayley-Hamilton", keyTopics: "Rank, system of linear equations, eigenvalues, eigenvectors, diagonalization", summaryNotes: "Focus on reducing matrices to echelon form for rank and consistency (Rouché-Capelli theorem). Use Cayley-Hamilton theorem to compute matrix powers and inverses cleanly in exams." },
            { title: "Chapter 2: Differential Calculus & Taylor Series", keyTopics: "Leibnitz theorem, partial derivatives, Euler's theorem, Taylor/Maclaurin expansion, Jacobians", summaryNotes: "Practice homogeneous functions with Euler's theorem (x*du/dx + y*du/dy = n*u) and maxima/minima via Lagrange multipliers." },
            { title: "Chapter 3: Ordinary Differential Equations", keyTopics: "Exact ODEs, integrating factors, higher-order linear ODEs with constant coefficients, Cauchy-Euler", summaryNotes: "Master Complementary Function (CF) roots and Particular Integral (PI) rules for exponential, trigonometric, and polynomial RHS terms." },
            { title: "Chapter 4: Laplace & Fourier Transforms", keyTopics: "First shifting theorem, derivatives of transforms, convolution theorem, half-range Fourier series", summaryNotes: "Laplace transforms convert linear ODEs into algebraic equations. Use inverse Laplace partial fractions and convolution carefully." },
            { title: "Chapter 5: Probability Distributions & Numerical Methods", keyTopics: "Binomial, Poisson, Normal distributions, Newton-Raphson, Simpson's rule, Runge-Kutta 4th order", summaryNotes: "Memorize RK-4 k1..k4 formulas and Newton-Raphson convergence criteria for high-scoring RGPV Part-B numericals." }
        ]
    },
    {
        id: "eb-kreyszig-math",
        title: "Advanced Engineering Mathematics",
        author: "Erwin Kreyszig",
        branch: "All Branches",
        subject: "Engineering Mathematics",
        edition: "10th Ed. Study Reader",
        isbn: "978-0470458365",
        pages: 1264,
        openUrl: "https://openlibrary.org/search?q=Advanced+Engineering+Mathematics+Kreyszig",
        summary: "Standard engineering mathematics guide covering PDEs, complex analysis, vector calculus, and numerical linear algebra.",
        chapters: [
            { title: "Chapter 1: First & Second Order Linear ODEs", keyTopics: "Separable equations, integrating factors, damped/undamped oscillators", summaryNotes: "Analyze transient vs steady-state behavior in mechanical and RLC electrical circuits." },
            { title: "Chapter 2: Vector Differential & Integral Calculus", keyTopics: "Gradient, divergence, curl, Gauss divergence, Stokes' & Green's theorems", summaryNotes: "Green's theorem bridges line integrals and double integrals; Gauss and Stokes extend it to 3D surfaces and volumes." },
            { title: "Chapter 3: Partial Differential Equations (PDEs)", keyTopics: "Heat equation, wave equation, Laplace equation, separation of variables", summaryNotes: "Separate u(x,t) = F(x)G(t), apply boundary conditions, and compute Fourier coefficients." },
            { title: "Chapter 4: Complex Analysis & Residue Integration", keyTopics: "Cauchy-Riemann equations, analytic functions, Cauchy's residue theorem", summaryNotes: "Identify poles inside the contour, evaluate residues, and sum 2*pi*i * Sum(Residues)." }
        ]
    },
    {
        id: "eb-ncert-pcm",
        title: "NCERT Physics, Chemistry & Mathematics Bridge Reference (Class XI-XII)",
        author: "NCERT Academic Board",
        branch: "All Branches",
        subject: "NCERT & First-Year Basics",
        edition: "Official Open PDF Portal",
        isbn: "NCERT-PCM-REF",
        pages: 920,
        openUrl: "https://ncert.nic.in/textbook.php",
        summary: "Essential foundation concepts from NCERT Class XI-XII Physics, Chemistry, and Mathematics for first-semester engineering mechanics, calculus, electrochemistry, and semiconductors.",
        chapters: [
            { title: "Unit 1: NCERT Calculus & Matrices Foundation", keyTopics: "Limits, continuity, derivatives, definite integrals, determinants, inverse matrices", summaryNotes: "Directly bridges 12th Mathematics to RGPV Engineering Mathematics I (BT-102) and II (BT-202)." },
            { title: "Unit 2: NCERT Optics, Electrostatics & Semiconductors", keyTopics: "Wave optics, interference, diffraction, p-n junction diode, Zener regulation", summaryNotes: "Core physical intuition behind Applied Physics lasers, optical fibers, and Basic Electronics units." },
            { title: "Unit 3: NCERT Electrochemistry, Polymers & Water Chemistry", keyTopics: "Nernst equation, galvanic cells, corrosion control, polymerization", summaryNotes: "Foundation for RGPV Engineering Chemistry (BT-101) numericals on EMF and hardness." }
        ]
    },
    {
        id: "eb-clrs-algo",
        title: "Introduction to Algorithms (CLRS)",
        author: "Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest, Clifford Stein",
        branch: "CSE",
        subject: "Algorithms & DSA",
        edition: "3rd/4th Ed. Study Reader",
        isbn: "978-0262046305",
        pages: 1312,
        openUrl: "https://openlibrary.org/search?q=Introduction+to+Algorithms+Cormen",
        summary: "Definitive textbook on asymptotic analysis, divide-and-conquer, dynamic programming, greedy algorithms, and graph algorithms.",
        chapters: [
            { title: "Chapter 1: Asymptotic Notation & Recurrences", keyTopics: "Big-O, Theta, Omega, Master Theorem, substitution & recursion tree methods", summaryNotes: "Apply Master Theorem T(n) = aT(n/b) + f(n) across all 3 cases cleanly." },
            { title: "Chapter 2: Sorting & Order Statistics", keyTopics: "MergeSort, QuickSort, HeapSort, CountingSort, lower bound O(n log n)", summaryNotes: "HeapSort achieves O(n log n) worst-case in-place; QuickSort averages O(n log n) with randomized pivots." },
            { title: "Chapter 3: Dynamic Programming & Greedy Choice", keyTopics: "Optimal substructure, overlapping subproblems, LCS, 0/1 Knapsack, Huffman, MST", summaryNotes: "Verify greedy-choice property before picking Kruskal/Prim/Dijkstra; use DP tables when choices overlap." },
            { title: "Chapter 4: Graph Algorithms & Shortest Paths", keyTopics: "BFS, DFS, Topological Sort, Dijkstra, Bellman-Ford, Floyd-Warshall", summaryNotes: "Dijkstra requires non-negative edges; Bellman-Ford detects negative weight cycles in O(VE)." }
        ]
    },
    {
        id: "eb-think-python",
        title: "Think Python: How to Think Like a Computer Scientist",
        author: "Allen B. Downey",
        branch: "CSE",
        subject: "Python Programming",
        edition: "2nd Ed. (Open License)",
        isbn: "978-1491939369",
        pages: 292,
        openUrl: "https://greenteapress.com/wp/think-python-2e/",
        summary: "Free open-licensed guide to Python fundamentals, recursion, lists, dictionaries, files, and object-oriented programming.",
        chapters: [
            { title: "Chapter 1: Variables, Functions & Conditionals", keyTopics: "Expressions, type rules, user-defined functions, boolean logic, recursion", summaryNotes: "Write pure, modular functions with clear base cases and trace stack frames carefully." },
            { title: "Chapter 2: Strings, Lists, Tuples & Dictionaries", keyTopics: "Slicing, mutability, list comprehensions, hash-based dict lookup", summaryNotes: "Lists are mutable sequences; tuples are immutable; dictionaries give O(1) average key lookup." },
            { title: "Chapter 3: Classes, Objects & Inheritance", keyTopics: "__init__, __str__, operator overloading, polymorphism", summaryNotes: "Encapsulate state inside classes cleanly and understand method resolution order (MRO)." }
        ]
    },
    {
        id: "eb-eloquent-js",
        title: "Eloquent JavaScript (4th Edition)",
        author: "Marijn Haverbeke",
        branch: "IT",
        subject: "Web Development",
        edition: "4th Ed. (Free Online Book)",
        isbn: "978-1718504103",
        pages: 440,
        openUrl: "https://eloquentjavascript.net/",
        summary: "Free modern JavaScript e-book covering closures, higher-order functions, DOM events, async/await, and Node.js modules.",
        chapters: [
            { title: "Chapter 1: Functions, Closures & Higher-Order Abstractions", keyTopics: "Lexical scope, map/filter/reduce, arrow functions", summaryNotes: "Functions capture their enclosing lexical bindings, enabling clean callbacks and state privacy." },
            { title: "Chapter 2: Asynchronous Programming & Event Loop", keyTopics: "Promises, async/await, microtask queue, fetch API", summaryNotes: "Always handle Promise rejections cleanly with try/catch in async handlers." },
            { title: "Chapter 3: Browser DOM, Events & Node.js APIs", keyTopics: "Event delegation, HTTP servers, Express-style routing", summaryNotes: "Attach delegated listeners cleanly and avoid blocking the main event loop thread." }
        ]
    },
    {
        id: "eb-kleppmann-ddia",
        title: "Designing Data-Intensive Applications",
        author: "Martin Kleppmann",
        branch: "CSE",
        subject: "Database & Distributed Systems",
        edition: "1st Ed. Study Reader",
        isbn: "978-1449373320",
        pages: 616,
        openUrl: "https://openlibrary.org/search?q=Designing+Data-Intensive+Applications+Kleppmann",
        summary: "Deep dive into reliable, scalable database architectures, B-Trees vs LSM-Trees, replication, partitioning, and consensus.",
        chapters: [
            { title: "Chapter 1: Storage Engines (B-Trees vs LSM-Trees)", keyTopics: "Write-ahead logs (WAL), SSTables, compaction, page-oriented B-trees", summaryNotes: "B-trees excel at point reads with fixed-size pages; LSM-trees optimize high write throughput via sequential appends." },
            { title: "Chapter 2: Replication & Consistency Models", keyTopics: "Single-leader, multi-leader, leaderless quorums (W + R > N), replication lag", summaryNotes: "Read-your-writes consistency ensures users immediately see updates they just submitted." },
            { title: "Chapter 3: Transactions, ACID & Isolation Levels", keyTopics: "Read Committed, Snapshot Isolation (MVCC), Serializable (2PL / SSI)", summaryNotes: "Understand dirty reads, write skew, and phantom anomalies to pick safe transaction guarantees." }
        ]
    },
    {
        id: "eb-silberschatz-dbms",
        title: "Database System Concepts",
        author: "Abraham Silberschatz, Henry F. Korth, S. Sudarshan",
        branch: "IT",
        subject: "Database Management",
        edition: "7th Ed. Study Reader",
        isbn: "978-0078022159",
        pages: 1376,
        openUrl: "https://www.db-book.com/",
        summary: "Core RGPV DBMS textbook covering ER modeling, SQL, relational algebra, 1NF-BCNF normalization, indexing, and concurrency control.",
        chapters: [
            { title: "Chapter 1: ER Diagrams & Relational Model", keyTopics: "Entity sets, cardinality, weak entities, foreign key constraints, relational algebra", summaryNotes: "Map M:N relationships into junction tables and enforce referential integrity cleanly." },
            { title: "Chapter 2: Normalization (1NF, 2NF, 3NF, BCNF)", keyTopics: "Functional dependencies, canonical cover, lossless join, dependency preservation", summaryNotes: "Every nontrivial FD X->A in BCNF requires X to be a superkey; 3NF also permits prime attributes on RHS." },
            { title: "Chapter 3: Concurrency & Recovery", keyTopics: "Conflict serializability, precedence graphs, Two-Phase Locking, ARIES WAL recovery", summaryNotes: "A schedule is conflict serializable iff its precedence graph is acyclic." }
        ]
    },
    {
        id: "eb-silberschatz-os",
        title: "Operating System Concepts",
        author: "Abraham Silberschatz, Peter B. Galvin, Greg Gagne",
        branch: "CSE",
        subject: "Operating Systems",
        edition: "10th Ed. Study Reader",
        isbn: "978-1119800361",
        pages: 1040,
        openUrl: "https://openlibrary.org/search?q=Operating+System+Concepts+Silberschatz",
        summary: "Standard textbook on processes, threads, CPU scheduling, synchronization, deadlocks, virtual memory, and disk scheduling.",
        chapters: [
            { title: "Chapter 1: Process States & CPU Scheduling", keyTopics: "PCB, context switch, FCFS, SJF, Round Robin, Multilevel Feedback Queue", summaryNotes: "Compute Turnaround Time = Completion - Arrival, and Waiting Time = Turnaround - Burst carefully." },
            { title: "Chapter 2: Synchronization & Deadlocks", keyTopics: "Critical section, mutex, semaphores, Banker's algorithm, Coffman conditions", summaryNotes: "Deadlock requires Mutual Exclusion, Hold & Wait, No Preemption, and Circular Wait simultaneously." },
            { title: "Chapter 3: Virtual Memory & Page Replacement", keyTopics: "Paging, TLB hit ratio, FIFO, LRU, Optimal, Belady's anomaly, thrashing", summaryNotes: "Effective Access Time = hit*(TLB+mem) + (1-hit)*(TLB+2*mem)." }
        ]
    },
    {
        id: "eb-tanenbaum-cn",
        title: "Computer Networks",
        author: "Andrew S. Tanenbaum, Nick Feamster, David J. Wetherall",
        branch: "IT",
        subject: "Computer Networks",
        edition: "6th Ed. Study Reader",
        isbn: "978-0136764052",
        pages: 960,
        openUrl: "https://openlibrary.org/search?q=Computer+Networks+Tanenbaum",
        summary: "Comprehensive OSI/TCP-IP protocol stack reference covering framing, MAC protocols, IP subnetting, TCP congestion control, and DNS/HTTP.",
        chapters: [
            { title: "Chapter 1: OSI & TCP/IP Layers + Data Link", keyTopics: "CRC, Sliding Window, Go-Back-N, Selective Repeat, CSMA/CD", summaryNotes: "Match sender/receiver window sizes carefully: 2^(m-1) for Selective Repeat, 2^m - 1 for Go-Back-N." },
            { title: "Chapter 2: Network Layer & IPv4 Subnetting", keyTopics: "CIDR, longest prefix match, Distance Vector vs Link State (OSPF/Dijkstra)", summaryNotes: "Subnet mask /n leaves 32-n host bits; usable hosts = 2^(32-n) - 2." },
            { title: "Chapter 3: Transport & Application Protocols", keyTopics: "TCP 3-way handshake, AIMD congestion control, DNS, HTTP/HTTPS, TLS", summaryNotes: "Understand slow start exponential growth up to ssthresh followed by linear congestion avoidance." }
        ]
    },
    {
        id: "eb-goodfellow-dl",
        title: "Deep Learning",
        author: "Ian Goodfellow, Yoshua Bengio, Aaron Courville",
        branch: "AIML",
        subject: "Artificial Intelligence & ML",
        edition: "Free Online Edition (MIT Press)",
        isbn: "978-0262035613",
        pages: 800,
        openUrl: "https://www.deeplearningbook.org/",
        summary: "Foundational open-access textbook on linear algebra for ML, backpropagation, regularization, CNNs, RNNs, and generative models.",
        chapters: [
            { title: "Chapter 1: ML Basics, Bias-Variance & Gradient Descent", keyTopics: "Loss functions, regularization (L1/L2), overfitting, SGD, Adam", summaryNotes: "Monitor validation loss vs training loss to balance model capacity and generalization." },
            { title: "Chapter 2: Deep Feedforward Networks & Backpropagation", keyTopics: "ReLU, softmax, cross-entropy, chain rule computational graphs", summaryNotes: "ReLU mitigates vanishing gradients across deep hidden layers." },
            { title: "Chapter 3: Convolutional & Sequence Architectures", keyTopics: "Convolution kernels, pooling, LSTM/GRU gates, attention concepts", summaryNotes: "CNNs exploit translation invariance and weight sharing for spatial feature hierarchies." }
        ]
    },
    {
        id: "eb-mano-digital",
        title: "Digital Design",
        author: "M. Morris Mano, Michael D. Ciletti",
        branch: "ECE",
        subject: "Digital Electronics",
        edition: "6th Ed. Study Reader",
        isbn: "978-0134549897",
        pages: 720,
        openUrl: "https://openlibrary.org/search?q=Digital+Design+Morris+Mano",
        summary: "Core Digital Electronics & Logic Design book covering Boolean algebra, K-Maps, combinational circuits, flip-flops, and FSM counters.",
        chapters: [
            { title: "Chapter 1: Boolean Algebra & Karnaugh Maps", keyTopics: "SOP/POS minimization, K-Maps up to 5 variables, don't-care conditions, NAND/NOR universality", summaryNotes: "Group powers of 2 (8, 4, 2, 1) to eliminate maximum literals per implicant." },
            { title: "Chapter 2: Combinational Logic (MUX, Decoders, Adders)", keyTopics: "Full adder, lookahead carry, 4:1/8:1 multiplexer implementation", summaryNotes: "A 2^n:1 MUX can implement any (n+1)-variable Boolean function cleanly." },
            { title: "Chapter 3: Sequential Circuits & State Machines", keyTopics: "SR/JK/D/T flip-flops, characteristic tables, Mealy vs Moore FSMs, synchronous counters", summaryNotes: "Derive flip-flop excitation equations via state transition tables and K-Maps." }
        ]
    },
    {
        id: "eb-boylestad-elec",
        title: "Electronic Devices and Circuit Theory",
        author: "Robert L. Boylestad, Louis Nashelsky",
        branch: "ECE",
        subject: "Basic & Analog Electronics",
        edition: "11th Ed. Study Reader",
        isbn: "978-0132622264",
        pages: 912,
        openUrl: "https://openlibrary.org/search?q=Electronic+Devices+Circuit+Theory+Boylestad",
        summary: "Essential reference for diode circuits, Zener regulators, BJT biasing, MOSFET amplifiers, and Op-Amp applications.",
        chapters: [
            { title: "Chapter 1: Semiconductor Diodes & Rectifiers", keyTopics: "PN junction VI characteristics, half/full-wave bridge rectifiers, Zener voltage regulation", summaryNotes: "Silicon barrier potential ~0.7V; bridge rectifiers achieve ripple factor ~0.482." },
            { title: "Chapter 2: BJT & MOSFET Amplifiers", keyTopics: "CE/CB/CC configurations, Q-point DC load line, voltage-divider biasing, small-signal r_e model", summaryNotes: "Voltage-divider bias stabilizes Q-point against beta variations." },
            { title: "Chapter 3: Operational Amplifiers (Op-Amps)", keyTopics: "Virtual short, inverting/non-inverting gain, summing, integrator, comparator", summaryNotes: "Under negative feedback, V+ equals V- and zero current enters input terminals." }
        ]
    },
    {
        id: "eb-mehta-ee",
        title: "Principles of Electrical Engineering & Machines",
        author: "V.K. Mehta, Rohit Mehta",
        branch: "Electrical",
        subject: "Basic Electrical Engineering",
        edition: "Study Reader",
        isbn: "978-8121924504",
        pages: 780,
        openUrl: "https://openlibrary.org/search?q=V.K.+Mehta+Electrical+Engineering",
        summary: "RGPV Basic Electrical & Electronics reference covering DC theorems, AC phasors, 3-phase power, transformers, and induction motors.",
        chapters: [
            { title: "Chapter 1: DC Network Theorems", keyTopics: "Mesh & nodal analysis, Thevenin, Norton, Superposition, Maximum Power Transfer", summaryNotes: "Find V_th (open-circuit voltage) and R_th (independent sources deactivated) cleanly." },
            { title: "Chapter 2: Single-Phase & Three-Phase AC Circuits", keyTopics: "RMS/average values, impedance phasors, power factor, Star-Delta transformations", summaryNotes: "In balanced Star: V_L = sqrt(3)*V_ph; in balanced Delta: I_L = sqrt(3)*I_ph." },
            { title: "Chapter 3: Transformers & Rotating Machines", keyTopics: "EMF equation, OC/SC tests, losses, efficiency, 3-phase induction motor slip", summaryNotes: "Maximum transformer efficiency occurs when iron losses equal copper losses." }
        ]
    },
    {
        id: "eb-bansal-som",
        title: "A Textbook of Strength of Materials & Mechanics",
        author: "R.K. Bansal",
        branch: "Mechanical",
        subject: "Mechanical & Civil Engineering",
        edition: "6th Ed. Study Reader",
        isbn: "978-8131808146",
        pages: 1120,
        openUrl: "https://openlibrary.org/search?q=R.K.+Bansal+Strength+of+Materials",
        summary: "Core Mechanical & Civil reference covering stress-strain, SFD/BMD, bending stresses, torsion of shafts, and columns.",
        chapters: [
            { title: "Chapter 1: Simple Stresses, Strains & Elastic Constants", keyTopics: "Hooke's law, Poisson's ratio, Young's/Bulk/Shear moduli relations, thermal stress", summaryNotes: "Remember E = 2G(1 + nu) = 3K(1 - 2*nu) for isotropic elastic conversions." },
            { title: "Chapter 2: Shear Force & Bending Moment Diagrams", keyTopics: "Simply supported, cantilever beams, point/UDL loads, point of contraflexure", summaryNotes: "Maximum bending moment occurs where shear force changes sign (dM/dx = V = 0)." },
            { title: "Chapter 3: Bending & Torsion Equations", keyTopics: "M/I = sigma/y = E/R, T/J = tau/r = G*theta/L, Euler buckling load", summaryNotes: "Apply neutral axis moment of inertia formulas cleanly for rectangular, circular, and I-sections." }
        ]
    },
    {
        id: "eb-punmia-civil",
        title: "Surveying & Building Construction Materials",
        author: "B.C. Punmia, Ashok Kumar Jain",
        branch: "Civil",
        subject: "Civil Engineering",
        edition: "Vol. I Study Reader",
        isbn: "978-8170088530",
        pages: 640,
        openUrl: "https://openlibrary.org/search?q=B.C.+Punmia+Surveying",
        summary: "Complete RGPV Civil Engineering guide covering chain/compass surveying, leveling, concrete mix, bricks, cement testing, and foundations.",
        chapters: [
            { title: "Chapter 1: Surveying Principles, Compass & Leveling", keyTopics: "Whole circle vs quadrantal bearing, local attraction, Rise & Fall vs HI leveling", summaryNotes: "Always verify arithmetic check: Sum(BS) - Sum(FS) = Last RL - First RL." },
            { title: "Chapter 2: Construction Materials & Concrete Technology", keyTopics: "OPC tests, slump test, water-cement ratio, curing, brick classifications", summaryNotes: "Lower w/c ratio increases compressive strength provided full compaction is achieved." }
        ]
    },
    {
        id: "eb-stallings-sec",
        title: "Cryptography and Network Security",
        author: "William Stallings",
        branch: "IT",
        subject: "Cybersecurity",
        edition: "8th Ed. Study Reader",
        isbn: "978-0134444284",
        pages: 768,
        openUrl: "https://openlibrary.org/search?q=Cryptography+Network+Security+Stallings",
        summary: "Authoritative textbook covering AES, RSA, Diffie-Hellman, SHA hashing, digital signatures, and TLS/HTTPS security.",
        chapters: [
            { title: "Chapter 1: Symmetric Encryption (DES & AES)", keyTopics: "Feistel structure, AES S-box/MixColumns, ECB/CBC/GCM block cipher modes", summaryNotes: "Use authenticated encryption (AES-GCM) instead of ECB which leaks repeated plaintext blocks." },
            { title: "Chapter 2: Public-Key Cryptography (RSA & Diffie-Hellman)", keyTopics: "Modular exponentiation, Euler totient phi(n), key exchange, MITM protection", summaryNotes: "Verify public keys with X.509 certificates to defeat man-in-the-middle attacks." }
        ]
    },
    {
        id: "eb-rsaggarwal-apt",
        title: "Quantitative Aptitude for Placements & GATE",
        author: "R.S. Aggarwal",
        branch: "All Branches",
        subject: "Aptitude & Placements",
        edition: "Revised Study Reader",
        isbn: "978-9352534029",
        pages: 896,
        openUrl: "https://openlibrary.org/search?q=Quantitative+Aptitude+R.S.+Aggarwal",
        summary: "Campus placement preparation guide covering percentages, ratios, time & work, permutations, probability, and data interpretation.",
        chapters: [
            { title: "Chapter 1: Number Systems, Percentages & Profit/Loss", keyTopics: "Divisibility, remainders, successive percentage changes, ratios", summaryNotes: "Successive x% and y% change equals (x + y + xy/100)%." },
            { title: "Chapter 2: Time, Work, Speed, Trains & Probability", keyTopics: "LCM work efficiency method, relative velocity, Bayes/conditional probability", summaryNotes: "LCM method eliminates fractions cleanly in pipe, cistern, and multi-worker questions." }
        ]
    }
];

export function ensureEbooksSeeded(db = getDb()) {
    const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM library_ebooks").get();
    if ((countRow?.cnt || 0) >= CURATED_EBOOKS.length) return;

    const now = new Date().toISOString();
    const stmt = db.prepare(`
        INSERT OR IGNORE INTO library_ebooks (
            id, title, author, branch, subject, edition, isbn, pages_estimate,
            summary, chapters_json, open_url, source_label, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'System', ?)
    `);

    for (const eb of CURATED_EBOOKS) {
        stmt.run(
            eb.id,
            eb.title,
            eb.author,
            eb.branch,
            eb.subject,
            eb.edition,
            eb.isbn,
            eb.pages,
            eb.summary,
            JSON.stringify(eb.chapters),
            eb.openUrl,
            "CampusFlow Online E-Book Reader",
            now
        );
    }
}

export function listLibraryEbooks({ q = "", author = "", branch = "All" } = {}) {
    const db = getDb();
    ensureEbooksSeeded(db);

    const rows = db.prepare("SELECT * FROM library_ebooks ORDER BY title ASC").all();
    const qLower = String(q || "").trim().toLowerCase();
    const aLower = String(author || "").trim().toLowerCase();
    const bVal = String(branch || "All").trim();

    const parsed = rows
        .map((r) => {
            let chapters = [];
            try {
                chapters = JSON.parse(r.chapters_json || "[]");
            } catch {
                chapters = [];
            }
            return { ...r, chapters };
        })
        .filter((eb) => {
            if (bVal && bVal !== "All" && eb.branch !== bVal && eb.branch !== "All Branches") return false;
            if (aLower && !eb.author.toLowerCase().includes(aLower)) return false;
            if (qLower) {
                const hay = `${eb.title} ${eb.author} ${eb.branch} ${eb.subject} ${eb.isbn} ${eb.summary}`.toLowerCase();
                if (!hay.includes(qLower)) return false;
            }
            return true;
        });

    return {
        branches: ["All", ...new Set(rows.map((r) => r.branch))],
        ebooks: parsed
    };
}

export async function lookupOrGenerateEbook({ title = "", author = "", branch = "CSE" } = {}) {
    const db = getDb();
    ensureEbooksSeeded(db);

    const cleanTitle = String(title || "").trim();
    const cleanAuthor = String(author || "").trim();
    const cleanBranch = String(branch || "CSE").trim() || "CSE";

    if (!cleanTitle && !cleanAuthor) {
        throw new Error("Enter an e-book title, topic, or author name.");
    }

    const existing = db
        .prepare("SELECT * FROM library_ebooks WHERE lower(title) LIKE ? AND lower(author) LIKE ? LIMIT 1")
        .get(`%${cleanTitle.toLowerCase()}%`, `%${cleanAuthor.toLowerCase()}%`);
    if (existing) {
        return {
            ebook: { ...existing, chapters: JSON.parse(existing.chapters_json || "[]") },
            geminiGenerated: false
        };
    }

    const systemInstruction = `
You are CampusFlow AI Digital Librarian for JNCT College engineering students.
Create a structured, accurate Online E-Book Study Reader entry for the requested book or topic.
Return strictly valid JSON:
{
  "title": string,
  "author": string,
  "subject": string,
  "edition": string,
  "summary": string,
  "chapters": [
    { "title": string, "keyTopics": string, "summaryNotes": string }
  ]
}
Include 4 to 5 concise engineering chapters with accurate technical study notes. Do not fabricate ISBN numbers.
`.trim();

    const promptText = `Book / Topic: "${cleanTitle || cleanAuthor}"\nAuthor hint: "${cleanAuthor || "Standard Engineering Reference"}"\nEngineering Branch: ${cleanBranch}`;

    let generated = null;
    let geminiGenerated = false;
    try {
        generated = await generateStructuredJsonWithGemini({ systemInstruction, promptText, temperature: 0.25 });
        if (generated?.title && Array.isArray(generated?.chapters) && generated.chapters.length) {
            geminiGenerated = true;
        }
    } catch {
        generated = null;
    }

    const finalTitle = generated?.title || cleanTitle || `Study Reader: ${cleanAuthor}`;
    const finalAuthor = generated?.author || cleanAuthor || "Academic Reference";
    const finalSubject = generated?.subject || `${cleanBranch} Engineering`;
    const finalEdition = generated?.edition || "Digital Study Edition";
    const finalSummary =
        generated?.summary ||
        `Structured study reader for ${finalTitle} (${cleanBranch}), organized into key engineering modules for quick online reading and revision.`;
    const chapters =
        Array.isArray(generated?.chapters) && generated.chapters.length
            ? generated.chapters.slice(0, 6).map((c, idx) => ({
                  title: String(c?.title || `Chapter ${idx + 1}`),
                  keyTopics: String(c?.keyTopics || finalSubject),
                  summaryNotes: String(c?.summaryNotes || "Core conceptual overview and formula applications.")
              }))
            : [
                  {
                      title: `Chapter 1: Foundations of ${finalTitle}`,
                      keyTopics: finalSubject,
                      summaryNotes: `Core definitions, engineering principles, and problem-solving framework for ${finalTitle}.`
                  },
                  {
                      title: `Chapter 2: Core Methods & Applications`,
                      keyTopics: `${cleanBranch} Core Topics`,
                      summaryNotes: "Step-by-step analytical derivations, worked methodology, and examination key points."
                  },
                  {
                      title: `Chapter 3: Exam Revision & Key Takeaways`,
                      keyTopics: "Important Questions & Formulas",
                      summaryNotes: "Summary checklist aligned with RGPV engineering curriculum expectations."
                  }
              ];

    const id = `eb-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const openUrl = `https://openlibrary.org/search?q=${encodeURIComponent(`${finalTitle} ${finalAuthor}`)}`;

    db.prepare(`
        INSERT INTO library_ebooks (
            id, title, author, branch, subject, edition, isbn, pages_estimate,
            summary, chapters_json, open_url, source_label, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, '', 360, ?, ?, ?, ?, 'Gemini E-Book Reader', ?)
    `).run(
        id,
        finalTitle,
        finalAuthor,
        cleanBranch,
        finalSubject,
        finalEdition,
        finalSummary,
        JSON.stringify(chapters),
        openUrl,
        geminiGenerated ? "Gemini AI E-Book Study Reader + OpenLibrary" : "CampusFlow E-Book Study Reader",
        now
    );

    const saved = db.prepare("SELECT * FROM library_ebooks WHERE id = ?").get(id);
    return {
        ebook: { ...saved, chapters },
        geminiGenerated
    };
}
