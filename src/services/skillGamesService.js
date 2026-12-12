import crypto from "crypto";
import { getDb } from "../db/database.js";
import {
    awardSkillGameCredits,
    getDateKey,
    SKILL_GAME_DAILY_REWARD_CAP
} from "./gamificationService.js";

export const SKILL_GAME_CATALOG = [
    {
        id: "formula_match",
        title: "Formula & Theorem Matchmaker",
        badge: "Matching Board",
        icon: "🔬",
        description: "Pair 5 engineering laws, theorems, or CS equations with their exact formulas on an interactive matching grid.",
        subjects: ["All Subjects", "Engineering Mathematics", "Applied Physics", "ECE & Electrical", "Computer Science", "Mechanical & Civil"],
        rewardSummary: "+4 to +15 Credits",
        mechanics: "Click-to-Pair Board"
    },
    {
        id: "word_scramble",
        title: "Tech Term & Concept Unscramble",
        badge: "Word Puzzle",
        icon: "🔤",
        description: "Unscramble scrambled core engineering & computer science keywords using clues and clickable letter tiles.",
        subjects: ["All Subjects", "Computer Science", "ECE & Electrical", "Engineering Mathematics", "Mechanical & Civil"],
        rewardSummary: "+4 to +15 Credits",
        mechanics: "Letter Tiles + Clue"
    },
    {
        id: "complexity_duel",
        title: "Algorithm Big-O Estimator",
        badge: "Code Complexity",
        icon: "⚡",
        description: "Analyze algorithms, data structures, and recurrences to determine exact Time and Space complexity bounds.",
        subjects: ["All Subjects", "Algorithms", "Data Structures"],
        rewardSummary: "+4 to +15 Credits",
        mechanics: "Algorithm Code Analysis"
    },
    {
        id: "logic_circuit",
        title: "Digital Logic Gate & Binary Lab",
        badge: "Hardware Simulator",
        icon: "🔌",
        description: "Trace multi-gate digital circuits (AND, OR, XOR, NAND, NOR), Karnaugh truths, and binary/2's-complement states.",
        subjects: ["All Subjects", "Digital Electronics", "Computer Architecture"],
        rewardSummary: "+4 to +15 Credits",
        mechanics: "Visual Gate Simulator"
    },
    {
        id: "sequence_solver",
        title: "Recurrence & Pattern Matrix",
        badge: "Quantitative Logic",
        icon: "🔢",
        description: "Solve recurrence relations T(n), bitwise shifts, prime deltas, and engineering aptitude number matrices.",
        subjects: ["All Subjects", "Engineering Mathematics", "General Aptitude", "Computer Science"],
        rewardSummary: "+4 to +15 Credits",
        mechanics: "Numerical Pattern Solver"
    },
    {
        id: "bug_hunter",
        title: "Code Bug Hunter & Diagnostics",
        badge: "Debug Challenge",
        icon: "🐞",
        description: "Inspect C, Python, Java, and JavaScript snippets line-by-line to pinpoint subtle runtime or logic bugs.",
        subjects: ["All Subjects", "Programming in C", "Python", "Java", "Web Development"],
        rewardSummary: "+4 to +15 Credits",
        mechanics: "Interactive Line Inspector"
    }
];

const FORMULA_BANK = [
    { id: "fm-ohm", term: "Ohm's Law", formula: "V = I × R", subject: "ECE & Electrical", difficulty: "Easy", explanation: "Voltage across a conductor equals current multiplied by resistance at constant temperature." },
    { id: "fm-kcl", term: "Kirchhoff's Current Law", formula: "Σ I_in = Σ I_out (at any node)", subject: "ECE & Electrical", difficulty: "Easy", explanation: "Conservation of electric charge dictates total current entering a junction equals total leaving it." },
    { id: "fm-newton2", term: "Newton's Second Law", formula: "F = m × a", subject: "Applied Physics", difficulty: "Easy", explanation: "Net force acting on a rigid body equals its mass times acceleration." },
    { id: "fm-hooke", term: "Hooke's Law (Elasticity)", formula: "σ = E × ε", subject: "Mechanical & Civil", difficulty: "Easy", explanation: "Within the elastic limit, axial stress σ is proportional to strain ε via Young's modulus E." },
    { id: "fm-euler", term: "Euler's Identity", formula: "e^(iπ) + 1 = 0", subject: "Engineering Mathematics", difficulty: "Easy", explanation: "Unifies five fundamental mathematical constants from Euler's formula e^(iθ) = cosθ + i sinθ." },
    { id: "fm-bayes", term: "Bayes' Theorem", formula: "P(A|B) = P(B|A)P(A) / P(B)", subject: "Engineering Mathematics", difficulty: "Medium", explanation: "Updates posterior probability of hypothesis A given observed evidence B." },
    { id: "fm-bernoulli", term: "Bernoulli's Equation", formula: "P + ½ρv² + ρgh = constant", subject: "Mechanical & Civil", difficulty: "Medium", explanation: "Conserves energy along a streamline for steady, incompressible, inviscid fluid flow." },
    { id: "fm-shannon", term: "Shannon-Hartley Capacity", formula: "C = B · log₂(1 + S/N)", subject: "ECE & Electrical", difficulty: "Medium", explanation: "Maximum error-free data rate C over an AWGN channel of bandwidth B and SNR S/N." },
    { id: "fm-acpower", term: "Three-Phase Active Power", formula: "P = √3 · V_L · I_L · cos(φ)", subject: "ECE & Electrical", difficulty: "Medium", explanation: "Balanced 3-phase power expressed in terms of line voltage, line current, and power factor." },
    { id: "fm-binary-height", term: "Balanced Binary Tree Height", formula: "h = O(log₂ n)", subject: "Computer Science", difficulty: "Easy", explanation: "An AVL or Red-Black tree with n nodes keeps height logarithmic in n." },
    { id: "fm-master", term: "Master Recurrence Form", formula: "T(n) = aT(n/b) + f(n)", subject: "Computer Science", difficulty: "Medium", explanation: "Divide-and-conquer recurrence comparing leaf work n^(log_b a) against merge cost f(n)." },
    { id: "fm-faraday", term: "Faraday's Law of Induction", formula: "ε = −N · (dΦ_B / dt)", subject: "Applied Physics", difficulty: "Medium", explanation: "Induced EMF opposes the rate of change of magnetic flux through N coil turns (Lenz's law)." },
    { id: "fm-laplace1", term: "Laplace Transform of Step u(t)", formula: "L{1} = 1 / s  (Re(s) > 0)", subject: "Engineering Mathematics", difficulty: "Medium", explanation: "Integrating e^(−st) from 0 to ∞ yields 1/s for positive real part of s." },
    { id: "fm-stokes", term: "Stokes' Drag Law", formula: "F_d = 6π · η · r · v", subject: "Mechanical & Civil", difficulty: "Hard", explanation: "Viscous drag on a small sphere of radius r moving slowly at velocity v in fluid viscosity η." },
    { id: "fm-debroglie", term: "de Broglie Wavelength", formula: "λ = h / p = h / (mv)", subject: "Applied Physics", difficulty: "Hard", explanation: "Relates particle momentum p to its matter wavelength λ using Planck's constant h." },
    { id: "fm-eigen", term: "Eigenvalue Equation", formula: "A · v = λ · v  (v ≠ 0)", subject: "Engineering Mathematics", difficulty: "Hard", explanation: "A non-zero eigenvector v scales purely by scalar eigenvalue λ under linear map A." },
    { id: "fm-cap", term: "CAP Theorem Guarantee", formula: "Pick at most 2: C, A, or P", subject: "Computer Science", difficulty: "Hard", explanation: "Under a network partition (P), a distributed data store trades off Consistency (C) vs Availability (A)." },
    { id: "fm-amdahl", term: "Amdahl's Speedup Limit", formula: "S = 1 / ((1 − p) + p / N)", subject: "Computer Science", difficulty: "Hard", explanation: "Maximum speedup with N processors is bounded by the sequential fraction (1 − p)." }
];

const WORD_SCRAMBLE_BANK = [
    { id: "ws-poly", word: "POLYMORPHISM", clue: "OOP principle allowing one interface to represent multiple underlying forms.", subject: "Computer Science", difficulty: "Easy", explanation: "Polymorphism lets derived classes override base methods cleanly." },
    { id: "ws-deadlock", word: "DEADLOCK", clue: "OS state where processes wait forever for resources held by one another.", subject: "Computer Science", difficulty: "Easy", explanation: "Requires mutual exclusion, hold & wait, no preemption, and circular wait." },
    { id: "ws-res", word: "RESONANCE", clue: "Circuit condition where inductive and capacitive reactances cancel (X_L = X_C).", subject: "ECE & Electrical", difficulty: "Easy", explanation: "At resonant frequency f_0 = 1/(2π√LC), RLC impedance is purely resistive." },
    { id: "ws-perm", word: "PERMUTATION", clue: "Ordered arrangement of distinct elements where sequence matters.", subject: "Engineering Mathematics", difficulty: "Easy", explanation: "Number of r-permutations of n distinct items is n! / (n − r)!." },
    { id: "ws-sema", word: "SEMAPHORE", clue: "Synchronization variable introduced by Dijkstra using wait() and signal().", subject: "Computer Science", difficulty: "Medium", explanation: "Controls concurrent access to shared critical sections or finite resource pools." },
    { id: "ws-eigen", word: "EIGENVALUE", clue: "Characteristic scalar λ satisfying det(A − λI) = 0.", subject: "Engineering Mathematics", difficulty: "Medium", explanation: "Essential for PCA dimensionality reduction, vibration modes, and stability analysis." },
    { id: "ws-induct", word: "INDUCTANCE", clue: "Circuit property measured in Henrys opposing sudden changes in electric current.", subject: "ECE & Electrical", difficulty: "Medium", explanation: "Induced voltage obeys v = L · (di/dt)." },
    { id: "ws-encap", word: "ENCAPSULATION", clue: "Bundling data attributes and methods inside a single class with access control.", subject: "Computer Science", difficulty: "Medium", explanation: "Protects internal object invariants via private fields and public getters/setters." },
    { id: "ws-trans", word: "TRANSDUCER", clue: "Device that converts energy from one physical domain (e.g. pressure) to electrical signal.", subject: "ECE & Electrical", difficulty: "Medium", explanation: "Thermocouples, strain gauges, and microphones are classic transducers." },
    { id: "ws-thermo", word: "ENTROPY", clue: "Thermodynamic measure of microscopic disorder or energy unavailable for work.", subject: "Mechanical & Civil", difficulty: "Medium", explanation: "Second law states total entropy of an isolated system never decreases." },
    { id: "ws-crypto", word: "CRYPTOGRAPHY", clue: "Practice of securing communication through ciphers, hashes, and public/private keys.", subject: "Computer Science", difficulty: "Medium", explanation: "Provides confidentiality, integrity, authentication, and non-repudiation." },
    { id: "ws-backprop", word: "BACKPROPAGATION", clue: "Gradient-chain algorithm that updates neural network weights from output loss backward.", subject: "Computer Science", difficulty: "Hard", explanation: "Applies calculus chain rule layer-by-layer to minimize the objective loss." },
    { id: "ws-amort", word: "AMORTIZATION", clue: "Analyzing average cost per operation over a worst-case sequence (e.g. dynamic array push).", subject: "Computer Science", difficulty: "Hard", explanation: "Dynamic array doubling takes O(n) occasionally, yielding O(1) amortized append." },
    { id: "ws-diff", word: "DIFFRACTION", clue: "Bending and spreading of waves when encountering an aperture or obstacle edge.", subject: "Engineering Mathematics", difficulty: "Hard", explanation: "Prominent when obstacle/slit width is comparable to the wave's wavelength." },
    { id: "ws-cavit", word: "CAVITATION", clue: "Vapor bubble formation and implosion inside high-velocity low-pressure pump zones.", subject: "Mechanical & Civil", difficulty: "Hard", explanation: "Occurs when local static pressure drops below the liquid's vapor pressure." },
    { id: "ws-nyquist", word: "NYQUIST", clue: "Sampling theorem stating f_s must exceed twice the signal's highest frequency component.", subject: "ECE & Electrical", difficulty: "Medium", explanation: "Sampling below 2·f_max introduces irreversible frequency aliasing." }
];

const COMPLEXITY_BANK = [
    {
        id: "cx-bsearch",
        title: "Binary Search on Sorted Array of size n",
        subject: "Algorithms",
        difficulty: "Easy",
        snippet: "int binarySearch(int a[], int n, int key) {\n  int l = 0, r = n - 1;\n  while (l <= r) {\n    int m = l + (r - l) / 2;\n    if (a[m] == key) return m;\n    if (a[m] < key) l = m + 1; else r = m - 1;\n  }\n  return -1;\n}",
        question: "What is the worst-case TIME complexity?",
        options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
        correctIndex: 1,
        explanation: "Each comparison halves the remaining search interval, taking at most ⌊log₂ n⌋ + 1 steps."
    },
    {
        id: "cx-hash-avg",
        title: "Hash Table Lookup (Uniform Hashing)",
        subject: "Data Structures",
        difficulty: "Easy",
        snippet: "// Hash map with load factor alpha = O(1)\nValue* lookup(HashMap *map, Key k);",
        question: "What is the AVERAGE-case lookup time complexity?",
        options: ["O(1)", "O(log n)", "O(n)", "O(n²)"],
        correctIndex: 0,
        explanation: "With a uniform hash function and constant load factor, bucket chains stay O(1) in expectation."
    },
    {
        id: "cx-nested-tri",
        title: "Triangular Nested Loop",
        subject: "Algorithms",
        difficulty: "Easy",
        snippet: "for (int i = 0; i < n; i++) {\n  for (int j = i + 1; j < n; j++) {\n    sum += a[i] * a[j];\n  }\n}",
        question: "What is the exact asymptotic TIME complexity?",
        options: ["O(n)", "O(n log n)", "O(n²)", "O(2^n)"],
        correctIndex: 2,
        explanation: "Total inner iterations = (n−1) + (n−2) + ... + 1 = n(n−1)/2 = Θ(n²)."
    },
    {
        id: "cx-mergesort",
        title: "Merge Sort Worst-Case",
        subject: "Algorithms",
        difficulty: "Medium",
        snippet: "// Recurrence: T(n) = 2T(n/2) + Θ(n)",
        question: "What are the worst-case TIME and auxiliary SPACE complexities?",
        options: ["Time O(n log n), Space O(1)", "Time O(n log n), Space O(n)", "Time O(n²), Space O(n)", "Time O(n), Space O(log n)"],
        correctIndex: 1,
        explanation: "By Master Theorem Case 2, T(n) = Θ(n log n), and standard array merge needs O(n) temporary buffer."
    },
    {
        id: "cx-heapify",
        title: "Bottom-Up Floyd Build-Heap",
        subject: "Data Structures",
        difficulty: "Medium",
        snippet: "for (int i = n/2 - 1; i >= 0; i--) {\n  siftDown(heap, n, i);\n}",
        question: "What is the tight TIME complexity of building a binary heap bottom-up?",
        options: ["O(n)", "O(n log n)", "O(log n)", "O(n²)"],
        correctIndex: 0,
        explanation: "Most nodes lie near the bottom with small height, so ∑ (n / 2^(h+1)) · O(h) converges to O(n)."
    },
    {
        id: "cx-dfs-list",
        title: "Graph DFS with Adjacency List",
        subject: "Algorithms",
        difficulty: "Medium",
        snippet: "dfs(G, u): mark u visited; for v in G.adj[u]: if !visited[v]: dfs(G, v)",
        question: "What is the TIME complexity for V vertices and E edges?",
        options: ["O(V²)", "O(V + E)", "O(E log V)", "O(V · E)"],
        correctIndex: 1,
        explanation: "Each vertex is visited once and each adjacency list edge is scanned O(1) times -> Θ(V + E)."
    },
    {
        id: "cx-quicksort-worst",
        title: "Unrandomized Quicksort on Sorted Input",
        subject: "Algorithms",
        difficulty: "Medium",
        snippet: "// Pivot always chosen as last element on already-sorted array",
        question: "What is the worst-case TIME complexity?",
        options: ["O(n log n)", "O(n)", "O(n²)", "O(log n)"],
        correctIndex: 2,
        explanation: "Choosing an extremum pivot yields T(n) = T(n−1) + Θ(n) = Θ(n²)."
    },
    {
        id: "cx-floyd",
        title: "Floyd-Warshall All-Pairs Shortest Paths",
        subject: "Algorithms",
        difficulty: "Hard",
        snippet: "for k = 1..V:\n  for i = 1..V:\n    for j = 1..V:\n      dist[i][j] = min(dist[i][j], dist[i][k] + dist[k][j])",
        question: "What are its TIME and SPACE complexities?",
        options: ["Time O(V³), Space O(V²)", "Time O(V² log V), Space O(V)", "Time O(V·E), Space O(V²)", "Time O(V³), Space O(V³)"],
        correctIndex: 0,
        explanation: "Three nested loops over V take Θ(V³) time while updating the 2D V×V matrix in-place."
    },
    {
        id: "cx-dijkstra-heap",
        title: "Dijkstra with Binary Min-Heap (Non-negative Edges)",
        subject: "Algorithms",
        difficulty: "Hard",
        snippet: "// Priority queue decrease-key / push on every relaxed edge",
        question: "What is the TIME complexity on a connected sparse graph?",
        options: ["O(V + E)", "O((V + E) log V)", "O(V³)", "O(E²)"],
        correctIndex: 1,
        explanation: "Each of V extract-min and up to E heap-push/decrease-key ops costs O(log V) -> O((V + E) log V)."
    },
    {
        id: "cx-master-c3",
        title: "Divide & Conquer Recurrence",
        subject: "Algorithms",
        difficulty: "Hard",
        snippet: "T(n) = 4T(n/2) + n³",
        question: "What is the tight bound for T(n) via the Master Theorem?",
        options: ["Θ(n²)", "Θ(n² log n)", "Θ(n³)", "Θ(n^4)"],
        correctIndex: 2,
        explanation: "n^(log₂ 4) = n², whereas f(n) = n³ dominates polynomially (Case 3), giving T(n) = Θ(n³)."
    }
];

const LOGIC_CIRCUIT_BANK = [
    {
        id: "lc-xor-1",
        title: "Single XOR Gate Output",
        subject: "Digital Electronics",
        difficulty: "Easy",
        diagram: { inputs: { A: 1, B: 1 }, gates: ["A XOR B"], label: "Inputs: A = 1, B = 1 → Gate: XOR" },
        question: "What is the binary output Y = A XOR B when A = 1 and B = 1?",
        placeholder: "Enter 0 or 1",
        acceptable: ["0"],
        explanation: "XOR outputs 1 only when inputs differ. Since A = 1 and B = 1 are equal, Y = 0."
    },
    {
        id: "lc-nand-1",
        title: "Single NAND Gate Output",
        subject: "Digital Electronics",
        difficulty: "Easy",
        diagram: { inputs: { A: 1, B: 0 }, gates: ["A NAND B"], label: "Inputs: A = 1, B = 0 → Gate: NAND" },
        question: "What is the output Y = NOT (A AND B) when A = 1 and B = 0?",
        placeholder: "Enter 0 or 1",
        acceptable: ["1"],
        explanation: "A AND B = 1 · 0 = 0; inverting gives NAND = 1."
    },
    {
        id: "lc-bin-dec",
        title: "Unsigned Binary to Decimal",
        subject: "Computer Architecture",
        difficulty: "Easy",
        diagram: { inputs: { Bits: "10110" }, gates: ["Place Values: 16, 8, 4, 2, 1"], label: "5-Bit Binary Register: 1 0 1 1 0₂" },
        question: "Convert binary 10110₂ into decimal:",
        placeholder: "Decimal integer",
        acceptable: ["22"],
        explanation: "1×16 + 0×8 + 1×4 + 1×2 + 0×1 = 16 + 4 + 2 = 22."
    },
    {
        id: "lc-stage2-1",
        title: "2-Stage Combinational Circuit",
        subject: "Digital Electronics",
        difficulty: "Medium",
        diagram: { inputs: { A: 1, B: 0, C: 1 }, gates: ["G1 = A OR B", "Y = G1 AND (NOT C)"], label: "Stage 1: G1 = A OR B  |  Stage 2: Y = G1 AND (!C)" },
        question: "Compute output Y when A = 1, B = 0, C = 1:",
        placeholder: "Enter 0 or 1",
        acceptable: ["0"],
        explanation: "G1 = 1 OR 0 = 1, while NOT C = 0. Thus Y = 1 AND 0 = 0."
    },
    {
        id: "lc-stage2-2",
        title: "Half-Adder Carry & Sum Parity",
        subject: "Digital Electronics",
        difficulty: "Medium",
        diagram: { inputs: { A: 1, B: 1, C: 0 }, gates: ["X = A XOR B", "Y = X NOR C"], label: "Stage 1: X = A XOR B  |  Stage 2: Y = X NOR C" },
        question: "Evaluate Y = (A XOR B) NOR C for A = 1, B = 1, C = 0:",
        placeholder: "Enter 0 or 1",
        acceptable: ["1"],
        explanation: "X = 1 XOR 1 = 0. Then X OR C = 0 OR 0 = 0, so NOR gives Y = 1."
    },
    {
        id: "lc-hex",
        title: "Binary to Hexadecimal Conversion",
        subject: "Computer Architecture",
        difficulty: "Medium",
        diagram: { inputs: { Byte: "1101 1010" }, gates: ["Nibble 1: 1101", "Nibble 2: 1010"], label: "8-Bit Register: 11011010₂" },
        question: "Convert 11011010₂ to Hexadecimal (without 0x prefix):",
        placeholder: "e.g., 3F or DA",
        acceptable: ["da"],
        explanation: "1101₂ = 13 = D, and 1010₂ = 10 = A → DA in hex."
    },
    {
        id: "lc-2comp",
        title: "8-Bit 2's Complement Signed Value",
        subject: "Computer Architecture",
        difficulty: "Hard",
        diagram: { inputs: { SignedByte: "11111010" }, gates: ["Invert + 1"], label: "Signed 8-bit: 11111010₂ (MSB = 1 → Negative)" },
        question: "What signed decimal integer does 8-bit 2's complement 11111010₂ represent?",
        placeholder: "e.g., -6",
        acceptable: ["-6"],
        explanation: "Invert bits → 00000101 (5), add 1 → 6, attach negative sign → -6."
    },
    {
        id: "lc-demorgan",
        title: "3-Input Universal Logic Gate Chain",
        subject: "Digital Electronics",
        difficulty: "Hard",
        diagram: { inputs: { A: 0, B: 1, C: 1 }, gates: ["P = A NAND B", "Q = B XOR C", "Y = P AND Q"], label: "P = A NAND B, Q = B XOR C → Y = P AND Q" },
        question: "Compute Y when A = 0, B = 1, C = 1:",
        placeholder: "Enter 0 or 1",
        acceptable: ["0"],
        explanation: "P = NOT(0 AND 1) = 1; Q = 1 XOR 1 = 0; Y = 1 AND 0 = 0."
    }
];

const SEQUENCE_SOLVER_BANK = [
    {
        id: "sq-fib-mod",
        title: "Prime-Delta Engineering Series",
        subject: "General Aptitude",
        difficulty: "Easy",
        prompt: "Find the next term in the series:  3,  5,  8,  13,  20,  31,  ?",
        acceptable: ["44"],
        explanation: "Successive differences are primes: +2, +3, +5, +7, +11, so next is +13 → 31 + 13 = 44."
    },
    {
        id: "sq-shift",
        title: "Bitwise Left-Shift Progression",
        subject: "Computer Science",
        difficulty: "Easy",
        prompt: "Find x_5 where x_1 = 3 and x_(k+1) = (x_k << 1) + 1:   3,  7,  15,  31,  ?",
        acceptable: ["63"],
        explanation: "Doubling and adding 1 yields 2ⁿ⁺¹ − 1: 31 × 2 + 1 = 63."
    },
    {
        id: "sq-fact",
        title: "Factorial Offset Pattern",
        subject: "Engineering Mathematics",
        difficulty: "Medium",
        prompt: "What completes the matrix row:   2,  3,  7,  25,  121,  ?",
        acceptable: ["721"],
        explanation: "Each term is n! + 1: 1!+1=2, 2!+1=3, 3!+1=7, 4!+1=25, 5!+1=121, 6!+1 = 720 + 1 = 721."
    },
    {
        id: "sq-rec1",
        title: "Linear Recurrence Relation",
        subject: "Engineering Mathematics",
        difficulty: "Medium",
        prompt: "Given T(1) = 2 and T(n) = 3·T(n−1) − 2 for n ≥ 2, compute T(4):",
        acceptable: ["28"],
        explanation: "T(1)=2, T(2)=3(2)−2=4, T(3)=3(4)−2=10, T(4)=3(10)−2 = 28."
    },
    {
        id: "sq-det",
        title: "2×2 Determinant Trace Pattern",
        subject: "Engineering Mathematics",
        difficulty: "Medium",
        prompt: "Matrix A = [[4, 3], [2, k]] has determinant det(A) = 14. Find k:",
        acceptable: ["5"],
        explanation: "det(A) = 4k − (3×2) = 4k − 6 = 14 → 4k = 20 → k = 5."
    },
    {
        id: "sq-mod",
        title: "Modular Cryptography Clock",
        subject: "Computer Science",
        difficulty: "Hard",
        prompt: "Compute (7^3 + 5) mod 11:",
        acceptable: ["7"],
        explanation: "7² = 49 ≡ 5 (mod 11). Then 7³ = 7×5 = 35 ≡ 2 (mod 11). Finally (2 + 5) mod 11 = 7."
    },
    {
        id: "sq-dp",
        title: "Staircase Climbing Ways",
        subject: "General Aptitude",
        difficulty: "Hard",
        prompt: "A student climbs 6 stairs taking either 1 or 2 steps at a time. How many distinct ways exist?",
        acceptable: ["13"],
        explanation: "Ways follow Fibonacci f(1)=1, f(2)=2, f(3)=3, f(4)=5, f(5)=8, f(6) = 13."
    }
];

const BUG_HUNTER_BANK = [
    {
        id: "bh-c-div",
        title: "C Floating-Point Average Calculation",
        language: "C",
        subject: "Programming in C",
        difficulty: "Easy",
        lines: [
            "1: int a = 5, b = 2;",
            "2: double avg;",
            "3: avg = (a + b) / 2;",
            "4: printf(\"%.2f\", avg);"
        ],
        buggyLine: 3,
        question: "Which line causes avg to become 3.00 instead of 3.50?",
        options: [
            "Line 1: int variables cannot store odd numbers",
            "Line 3: integer division (a + b) / 2 truncates before assignment",
            "Line 4: %.2f expects an integer format argument",
            "Line 2: double is uninitialized"
        ],
        correctIndex: 1,
        explanation: "Both (a + b) and 2 are int, so C performs integer division (7 / 2 = 3) before converting to double. Use 2.0."
    },
    {
        id: "bh-c-bounds",
        title: "C Array Off-by-One Traversal",
        language: "C",
        subject: "Programming in C",
        difficulty: "Easy",
        lines: [
            "1: int arr[5] = {10, 20, 30, 40, 50};",
            "2: int sum = 0;",
            "3: for (int i = 0; i <= 5; i++)",
            "4:     sum += arr[i];"
        ],
        buggyLine: 3,
        question: "Identify the line causing undefined behavior (buffer overrun):",
        options: [
            "Line 1: braces are invalid in array initialization",
            "Line 2: sum should start at 1",
            "Line 3: loop condition i <= 5 accesses out-of-bounds arr[5]",
            "Line 4: += cannot be used with arrays"
        ],
        correctIndex: 2,
        explanation: "Valid indices for int arr[5] are 0..4. Loop condition must be i < 5."
    },
    {
        id: "bh-py-mut",
        title: "Python Mutable Default Argument Trap",
        language: "Python",
        subject: "Python",
        difficulty: "Medium",
        lines: [
            "1: def add_score(val, scores=[]):",
            "2:     scores.append(val)",
            "3:     return scores",
            "4: print(add_score(10), add_score(20))"
        ],
        buggyLine: 1,
        question: "Why does the second call return [10, 20] instead of [20]?",
        options: [
            "Line 1: default list [] is evaluated once at function definition time",
            "Line 2: append() mutates integers into lists",
            "Line 3: return does not clear local variables",
            "Line 4: print() caches return lists"
        ],
        correctIndex: 0,
        explanation: "In Python, mutable default arguments persist across invocations. Use scores=None and initialize inside."
    },
    {
        id: "bh-java-str",
        title: "Java String Comparison Pitfall",
        language: "Java",
        subject: "Java",
        difficulty: "Medium",
        lines: [
            "1: String a = new String(\"JNCT\");",
            "2: String b = \"JNCT\";",
            "3: if (a == b) System.out.println(\"Match\");",
            "4: else System.out.println(\"Different\");"
        ],
        buggyLine: 3,
        question: "Why does this snippet print 'Different'?",
        options: [
            "Line 1: String constructor does not support uppercase",
            "Line 2: String literals are immutable",
            "Line 3: == compares object references, not character contents (.equals)",
            "Line 4: else cannot follow single-line if"
        ],
        correctIndex: 2,
        explanation: "`new String(\"JNCT\")` allocates a distinct heap object from the string pool literal, so `a == b` is false; use `a.equals(b)`."
    },
    {
        id: "bh-js-var",
        title: "JavaScript Async Loop Closure Capture",
        language: "JavaScript",
        subject: "Web Development",
        difficulty: "Hard",
        lines: [
            "1: for (var i = 0; i < 3; i++) {",
            "2:   setTimeout(() => console.log(i), 10);",
            "3: }",
            "4: // Expected: 0, 1, 2  |  Actual: 3, 3, 3"
        ],
        buggyLine: 1,
        question: "What causes 3, 3, 3 to be logged instead of 0, 1, 2?",
        options: [
            "Line 1: var is function-scoped, so all callbacks share the same final i = 3",
            "Line 2: arrow functions cannot read outer variables",
            "Line 2: setTimeout delay 10ms skips i = 0",
            "Line 3: closing brace terminates async timers"
        ],
        correctIndex: 0,
        explanation: "`var i` creates one shared binding across all iterations; using block-scoped `let i` captures each iteration value."
    },
    {
        id: "bh-c-rec",
        title: "C Recursion Missing Base Case",
        language: "C",
        subject: "Programming in C",
        difficulty: "Hard",
        lines: [
            "1: int fact(int n) {",
            "2:     if (n < 0) return -1;",
            "3:     return n * fact(n - 1);",
            "4: }"
        ],
        buggyLine: 2,
        question: "What happens when calling fact(4)?",
        options: [
            "Returns 24 cleanly",
            "Returns -24 because base case stops at n = -1 instead of n == 0",
            "Returns 0 immediately",
            "Throws a compile-time syntax error"
        ],
        correctIndex: 1,
        explanation: "At n = 0 it computes 0 * fact(-1) = 0? Wait: actually 4*3*2*1*0*(-1) = 0, OR missing n == 0 base case makes fact(0) return 0 * -1 = 0! Wait — check carefully!"
    }
];

// Replace bh-c-rec option cleanly so every word is mathematically exact:
BUG_HUNTER_BANK[BUG_HUNTER_BANK.length - 1] = {
    id: "bh-c-rec",
    title: "C Sum Recursion Missing Base Case",
    language: "C",
    subject: "Programming in C",
    difficulty: "Hard",
    lines: [
        "1: int sumTo(int n) {",
        "2:     if (n < 0) return 1;",
        "3:     return n + sumTo(n - 1);",
        "4: }"
    ],
    buggyLine: 2,
    question: "Why does sumTo(3) return 7 instead of 6?",
    options: [
        "Line 2 stops at n < 0 returning 1 instead of returning 0 when n <= 0",
        "Line 3 subtracts 1 twice per call",
        "Line 1 uses int instead of void",
        "Line 4 causes infinite stack overflow"
    ],
    correctIndex: 0,
    explanation: "sumTo(3) adds 3 + 2 + 1 + 0 + sumTo(-1)[1] = 7. Changing line 2 to `if (n <= 0) return 0;` fixes it."
};

function shuffleArray(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function scrambleWordDeterministicNonIdentity(word) {
    const upper = word.toUpperCase();
    const chars = upper.split("");
    for (let attempt = 0; attempt < 10; attempt += 1) {
        const mixed = shuffleArray(chars).join("");
        if (mixed !== upper) return mixed;
    }
    return chars.slice(1).join("") + chars[0];
}

function pickByFilters(bank, { subject = "All Subjects", difficulty = "Medium" }, count = 5) {
    let pool = bank.filter((item) => subject === "All Subjects" || item.subject === subject);
    if (!pool.length) pool = bank;

    const exactDiff = pool.filter((item) => item.difficulty === difficulty);
    const others = pool.filter((item) => item.difficulty !== difficulty);
    return [...shuffleArray(exactDiff), ...shuffleArray(others)].slice(0, Math.min(count, pool.length));
}

export function getSkillGamesCatalogForUser(userId) {
    const db = getDb();
    const dateKey = getDateKey(new Date());
    const todayPrefix = `${dateKey}%`;

    const statsRows = db
        .prepare(`
            SELECT
                game_type,
                COUNT(*) AS played_count,
                COALESCE(MAX(accuracy_pct), 0) AS best_accuracy,
                COALESCE(MAX(score), 0) AS best_score,
                COALESCE(SUM(credits_awarded), 0) AS total_credits
            FROM skill_game_sessions
            WHERE user_id = ? AND submitted = 1
            GROUP BY game_type
        `)
        .all(userId);

    const statsByType = new Map(statsRows.map((r) => [r.game_type, r]));

    const rewardedToday = Number(
        db
            .prepare("SELECT COUNT(*) AS cnt FROM credit_ledger WHERE user_id = ? AND activity_type = 'skill_game' AND created_at LIKE ?")
            .get(userId, todayPrefix)?.cnt || 0
    );

    const recentSessions = db
        .prepare(`
            SELECT id, game_type, subject, difficulty, correct_count, total_items, score, max_score, accuracy_pct, credits_awarded, submitted_at
            FROM skill_game_sessions
            WHERE user_id = ? AND submitted = 1
            ORDER BY submitted_at DESC
            LIMIT 8
        `)
        .all(userId);

    return {
        games: SKILL_GAME_CATALOG.map((g) => {
            const st = statsByType.get(g.id);
            return {
                ...g,
                stats: {
                    playedCount: st?.played_count || 0,
                    bestAccuracy: st?.best_accuracy || 0,
                    bestScore: st?.best_score || 0,
                    totalCredits: st?.total_credits || 0
                }
            };
        }),
        rewardedGamesToday: rewardedToday,
        dailyRewardCap: SKILL_GAME_DAILY_REWARD_CAP,
        recentSessions
    };
}

export function startSkillGameSession({ userId, gameType, subject = "All Subjects", difficulty = "Medium" }) {
    const meta = SKILL_GAME_CATALOG.find((g) => g.id === gameType);
    if (!meta) {
        const err = new Error("Unsupported skill game type.");
        err.statusCode = 400;
        throw err;
    }

    const safeDiff = ["Easy", "Medium", "Hard"].includes(difficulty) ? difficulty : "Medium";
    let roundPayload;
    let clientRound;

    if (gameType === "formula_match") {
        const selected = pickByFilters(FORMULA_BANK, { subject, difficulty: safeDiff }, 5);
        const leftTerms = selected.map((x) => ({ id: x.id, term: x.term, subject: x.subject }));
        const rightFormulas = shuffleArray(selected).map((x) => ({ matchId: x.id, formula: x.formula }));
        roundPayload = { items: selected };
        clientRound = { leftTerms, rightFormulas, totalItems: selected.length };
    } else if (gameType === "word_scramble") {
        const selected = pickByFilters(WORD_SCRAMBLE_BANK, { subject, difficulty: safeDiff }, 5).map((item) => ({
            ...item,
            scrambled: scrambleWordDeterministicNonIdentity(item.word)
        }));
        roundPayload = { items: selected };
        clientRound = {
            items: selected.map((x) => ({
                id: x.id,
                subject: x.subject,
                difficulty: x.difficulty,
                clue: x.clue,
                scrambled: x.scrambled,
                length: x.word.length,
                hintLetter: x.word[0]
            })),
            totalItems: selected.length
        };
    } else if (gameType === "complexity_duel") {
        const selected = pickByFilters(COMPLEXITY_BANK, { subject, difficulty: safeDiff }, 5);
        roundPayload = { items: selected };
        clientRound = {
            items: selected.map((x) => ({
                id: x.id,
                title: x.title,
                subject: x.subject,
                difficulty: x.difficulty,
                snippet: x.snippet,
                question: x.question,
                options: x.options
            })),
            totalItems: selected.length
        };
    } else if (gameType === "logic_circuit") {
        const selected = pickByFilters(LOGIC_CIRCUIT_BANK, { subject, difficulty: safeDiff }, 5);
        roundPayload = { items: selected };
        clientRound = {
            items: selected.map((x) => ({
                id: x.id,
                title: x.title,
                subject: x.subject,
                difficulty: x.difficulty,
                diagram: x.diagram,
                question: x.question,
                placeholder: x.placeholder
            })),
            totalItems: selected.length
        };
    } else if (gameType === "sequence_solver") {
        const selected = pickByFilters(SEQUENCE_SOLVER_BANK, { subject, difficulty: safeDiff }, 5);
        roundPayload = { items: selected };
        clientRound = {
            items: selected.map((x) => ({
                id: x.id,
                title: x.title,
                subject: x.subject,
                difficulty: x.difficulty,
                prompt: x.prompt
            })),
            totalItems: selected.length
        };
    } else {
        const selected = pickByFilters(BUG_HUNTER_BANK, { subject, difficulty: safeDiff }, 5);
        roundPayload = { items: selected };
        clientRound = {
            items: selected.map((x) => ({
                id: x.id,
                title: x.title,
                language: x.language,
                subject: x.subject,
                difficulty: x.difficulty,
                lines: x.lines,
                question: x.question,
                options: x.options
            })),
            totalItems: selected.length
        };
    }

    const db = getDb();
    const sessionId = `sgame_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(`
        INSERT INTO skill_game_sessions (
            id, user_id, game_type, subject, difficulty, payload_json, total_items, max_score, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        sessionId,
        userId,
        gameType,
        subject,
        safeDiff,
        JSON.stringify(roundPayload),
        clientRound.totalItems,
        clientRound.totalItems * 20,
        now
    );

    return {
        sessionId,
        gameType,
        gameMeta: meta,
        subject,
        difficulty: safeDiff,
        ...clientRound
    };
}

function normText(v) {
    return String(v ?? "").trim().toLowerCase().replace(/\s+/g, "");
}

export function submitSkillGameSession({ userId, sessionId, answers = {}, durationSeconds = 0 }) {
    const db = getDb();
    const session = db.prepare("SELECT * FROM skill_game_sessions WHERE id = ? AND user_id = ?").get(sessionId, userId);

    if (!session) {
        const err = new Error("Skill game session not found.");
        err.statusCode = 404;
        throw err;
    }

    const meta = SKILL_GAME_CATALOG.find((g) => g.id === session.game_type) || { title: session.game_type };
    const payload = JSON.parse(session.payload_json || "{}");
    const items = payload.items || [];

    if (session.submitted) {
        const err = new Error("This game session has already been submitted.");
        err.statusCode = 409;
        throw err;
    }

    let correctCount = 0;
    const review = items.map((item) => {
        if (session.game_type === "formula_match") {
            const chosenId = answers[item.id] || "";
            const isCorrect = chosenId === item.id;
            if (isCorrect) correctCount += 1;
            const chosenObj = items.find((x) => x.id === chosenId);
            return {
                id: item.id,
                label: item.term,
                userAnswer: chosenObj ? chosenObj.formula : "Not paired",
                correctAnswer: item.formula,
                isCorrect,
                explanation: item.explanation
            };
        }

        if (session.game_type === "word_scramble") {
            const raw = normText(answers[item.id]);
            const expected = normText(item.word);
            const isCorrect = raw.length > 0 && raw === expected;
            if (isCorrect) correctCount += 1;
            return {
                id: item.id,
                label: `${item.scrambled} (${item.subject})`,
                userAnswer: String(answers[item.id] || "").trim() || "Unanswered",
                correctAnswer: item.word,
                isCorrect,
                explanation: item.explanation
            };
        }

        if (session.game_type === "complexity_duel" || session.game_type === "bug_hunter") {
            const idx = answers[item.id] !== undefined && answers[item.id] !== null && answers[item.id] !== ""
                ? Number(answers[item.id])
                : -1;
            const isCorrect = Number.isInteger(idx) && idx === item.correctIndex;
            if (isCorrect) correctCount += 1;
            return {
                id: item.id,
                label: item.title,
                userAnswer: Number.isInteger(idx) && item.options[idx] ? item.options[idx] : "Unanswered",
                correctAnswer: item.options[item.correctIndex],
                isCorrect,
                explanation: item.explanation
            };
        }

        // logic_circuit or sequence_solver
        const raw = normText(answers[item.id]);
        const acceptable = (item.acceptable || []).map(normText);
        const isCorrect = raw.length > 0 && acceptable.includes(raw);
        if (isCorrect) correctCount += 1;
        return {
            id: item.id,
            label: item.title,
            userAnswer: String(answers[item.id] || "").trim() || "Unanswered",
            correctAnswer: item.acceptable[0],
            isCorrect,
            explanation: item.explanation
        };
    });

    const totalItems = items.length || 1;
    const accuracyPct = Math.round((correctCount / totalItems) * 1000) / 10;
    const score = correctCount * 20;
    const maxScore = totalItems * 20;
    const safeDuration = Math.max(1, Math.min(3600, Math.trunc(Number(durationSeconds) || 0)));
    const submittedAt = new Date().toISOString();

    db.prepare(`
        UPDATE skill_game_sessions
        SET answers_json = ?,
            correct_count = ?,
            score = ?,
            accuracy_pct = ?,
            duration_seconds = ?,
            submitted = 1,
            submitted_at = ?
        WHERE id = ?
    `).run(
        JSON.stringify(answers),
        correctCount,
        score,
        accuracyPct,
        safeDuration,
        submittedAt,
        session.id
    );

    const reward = awardSkillGameCredits({
        userId,
        sessionId: session.id,
        gameTitle: meta.title,
        difficulty: session.difficulty,
        correctCount,
        totalItems,
        accuracyPct
    });

    db.prepare("UPDATE skill_game_sessions SET credits_awarded = ? WHERE id = ?").run(
        reward.creditsEarned || 0,
        session.id
    );

    return {
        sessionId: session.id,
        gameType: session.game_type,
        gameTitle: meta.title,
        difficulty: session.difficulty,
        correctCount,
        totalItems,
        score,
        maxScore,
        accuracyPct,
        durationSeconds: safeDuration,
        reward,
        review
    };
}
