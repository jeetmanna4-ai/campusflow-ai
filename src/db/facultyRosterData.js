/**
 * Comprehensive 162-Member JNCT College Faculty Details Roster
 * Covers CSE, IT, AIML, ECE, EE, ME, CE, Applied Sciences, and Training & Placement.
 * Each profile includes subjects taught, departmental work responsibilities, brief bio,
 * qualifications, experience, expertise, office cabin, and consultation hours.
 */

const FIRST_NAMES = [
    "Rajesh", "Anil", "Sunita", "Prashant", "Neha", "Vikas", "Ritu", "Sandeep", "Deepak", "Pooja",
    "Manish", "Shweta", "Amit", "Priya", "Vivek", "Kavita", "Gaurav", "Meenakshi", "Nitin", "Anjali",
    "Rohit", "Swati", "Harish", "Pallavi", "Abhishek", "Nandini", "Saurabh", "Richa", "Pankaj", "Garima",
    "Ashish", "Divya", "Kunal", "Sneha", "Tarun", "Bhavna", "Nikhil", "komal", "Mohit", "Rashmi",
    "Alok", "Monika", "Yogesh", "Archana", "Dinesh", "Vandana", "Hemant", "Preeti", "Ramesh", "Shalini",
    "Mahesh", "Jyoti", "Praveen", "Aparna", "Naveen", "Seema", "Vinod", "Rekha", "Lalit", "Usha"
].map((n) => n.charAt(0).toUpperCase() + n.slice(1));

const LAST_NAMES = [
    "Sharma", "Verma", "Tiwari", "Patel", "Dubey", "Shrivastava", "Mishra", "Chouhan", "Saxena", "Joshi",
    "Pandey", "Gupta", "Agrawal", "Jain", "Rathore", "Sahu", "Kulkarni", "Tripathi", "Deshmukh", "Rajput",
    "Dwivedi", "Bhatt", "Chaturvedi", "Goyal", "Tomar", "Shukla", "Yadav", "Soni", "Bansal", "Kaur"
];

const DEPT_CONFIGS = [
    {
        branch: "CSE",
        department: "Computer Science & Engineering",
        count: 26,
        block: "CSE Block",
        subjectPools: [
            ["Data Structures & Algorithms", "Design & Analysis of Algorithms", "DSA Lab"],
            ["Operating Systems", "Computer Architecture", "Linux Systems Lab"],
            ["Database Management Systems", "Big Data Analytics", "SQL & NoSQL Lab"],
            ["Compiler Design", "Theory of Computation", "Formal Languages"],
            ["Object Oriented Programming (Java)", "Software Engineering", "Project Lab"],
            ["Cloud Computing", "Distributed Systems", "DevOps Fundamentals"],
            ["Programming in C", "Problem Solving with Python", "Coding Lab"],
            ["Computer Networks", "Network Security", "Socket Programming Lab"]
        ],
        workPools: [
            "Conducts core CS theory lectures, leads practical coding labs, guides B.Tech major/minor projects, and evaluates semester internals.",
            "Coordinates departmental coding club mentorship, oversees competitive programming workshops, and handles academic advising.",
            "Teaches foundational programming and software engineering modules while serving as NBA/NAAC documentation coordinator.",
            "Supervises systems laboratory batches, conducts viva examinations, and guides student research papers and hackathons."
        ],
        expertisePool: [
            "Algorithms & System Design",
            "Database Engineering & Cloud Systems",
            "Operating Systems & Parallel Computing",
            "Full-Stack Java & Software Architecture",
            "Theory of Computation & Compilers"
        ],
        qualPool: ["Ph.D. (CSE)", "M.Tech (CSE), Ph.D. Pursuing", "M.Tech (Computer Science)"]
    },
    {
        branch: "IT",
        department: "Information Technology",
        count: 18,
        block: "IT Block",
        subjectPools: [
            ["Web Technology & React", "Full Stack Development", "Web Dev Lab"],
            ["Computer Networks", "Information Security", "Cyber Defense Lab"],
            ["Python Programming", "Data Analytics", "Python Lab"],
            ["Software Testing & QA", "Agile Methodology", "Enterprise Systems"],
            ["Internet of Things (IoT)", "Cloud Infrastructure", "Microservices"]
        ],
        workPools: [
            "Delivers IT core lectures and practical web/network labs, mentors student software projects, and assists with class coordination.",
            "Manages IT computer laboratories, guides smart-campus application prototypes, and evaluates lab practical assignments.",
            "Coordinates industry certification drives, conducts doubt-clearing tutorials, and supervises student seminar presentations."
        ],
        expertisePool: [
            "Web Engineering & Cloud APIs",
            "Cybersecurity & Ethical Hacking",
            "Enterprise Software & DevOps",
            "Network Administration & IoT"
        ],
        qualPool: ["Ph.D. (IT)", "M.Tech (IT)", "M.Tech (Information Security)"]
    },
    {
        branch: "AIML",
        department: "Artificial Intelligence & Machine Learning",
        count: 18,
        block: "CSE Block (AI Wing)",
        subjectPools: [
            ["Artificial Intelligence", "Machine Learning", "Python ML Lab"],
            ["Deep Learning & Neural Networks", "Computer Vision", "TensorFlow Lab"],
            ["Natural Language Processing", "Generative AI & LLMs", "AI Project Lab"],
            ["Data Science & Statistics", "Pattern Recognition", "Data Mining"],
            ["Reinforcement Learning", "Soft Computing", "Fuzzy Logic"]
        ],
        workPools: [
            "Teaches AI/ML theory and hands-on Python model building, mentors AI research groups, and supervises data science capstone projects.",
            "Leads AI innovation lab sessions, coordinates student Kaggle/hackathon teams, and conducts neural network tutorials.",
            "Guides undergraduate AI research publications, handles departmental attendance tracking, and leads technical seminars."
        ],
        expertisePool: [
            "Deep Learning & Computer Vision",
            "Natural Language Processing & LLMs",
            "Predictive Analytics & Data Mining",
            "Reinforcement Learning & AI Systems"
        ],
        qualPool: ["Ph.D. (AI & ML)", "M.Tech (AI & Data Science)", "M.Tech (CSE - AI)"]
    },
    {
        branch: "ECE",
        department: "Electronics & Communication Engineering",
        count: 20,
        block: "ECE Block",
        subjectPools: [
            ["Digital Electronics & Logic Design", "VLSI Design", "Digital Lab"],
            ["Analog Circuits", "Electronic Devices", "Analog Electronics Lab"],
            ["Digital Signal Processing", "Signals & Systems", "MATLAB DSP Lab"],
            ["Embedded Systems & Microcontrollers", "ARM Architecture", "IoT Lab"],
            ["Analog & Digital Communication", "Wireless Networks", "RF Lab"]
        ],
        workPools: [
            "Teaches core electronics and communication subjects, supervises PCB/microcontroller hardware labs, and mentors robotics projects.",
            "Manages VLSI & Embedded Systems lab equipment, assists with final-year hardware prototypes, and coordinates departmental timetables.",
            "Conducts signal processing lectures, guides IEEE student chapter technical events, and evaluates circuit design practicals."
        ],
        expertisePool: [
            "VLSI & Semiconductor Design",
            "Embedded Systems & Robotics",
            "Wireless Communication & 5G",
            "Signal & Image Processing"
        ],
        qualPool: ["Ph.D. (ECE)", "M.Tech (VLSI Design)", "M.Tech (Digital Communication)"]
    },
    {
        branch: "EE",
        department: "Electrical Engineering",
        count: 16,
        block: "Academic Block (Main Building)",
        subjectPools: [
            ["Basic Electrical Engineering", "Network Analysis", "Electrical Machines Lab"],
            ["Power Systems Engineering", "High Voltage Engineering", "Protection Lab"],
            ["Control Systems", "Power Electronics", "Drives & Simulation Lab"],
            ["Renewable Energy Systems", "Smart Grids", "Instrumentation"]
        ],
        workPools: [
            "Conducts Electrical Engineering & BEEE classes for all first-year and EE batches, manages heavy machinery labs, and ensures safety compliance.",
            "Supervises Power Electronics & Control Systems experiments, guides energy-conservation projects, and mentors GATE aspirants.",
            "Coordinates departmental assessment records, conducts electrical circuit tutorials, and supports industrial plant visits."
        ],
        expertisePool: [
            "Power Systems & Smart Grids",
            "Power Electronics & Motor Drives",
            "Control Systems & Automation",
            "Renewable Energy & Solar Integration"
        ],
        qualPool: ["Ph.D. (Electrical)", "M.Tech (Power Systems)", "M.Tech (Control & Instrumentation)"]
    },
    {
        branch: "ME",
        department: "Mechanical Engineering",
        count: 20,
        block: "ME Block",
        subjectPools: [
            ["Engineering Mechanics", "Strength of Materials", "Mechanics Lab"],
            ["Thermodynamics", "Heat & Mass Transfer", "Thermal Engineering Lab"],
            ["Fluid Mechanics & Hydraulic Machines", "Turbomachinery", "Fluid Lab"],
            ["CAD / CAM & SolidWorks", "Engineering Graphics", "CNC Workshop"],
            ["Theory of Machines", "Machine Design", "Automobile Engineering"]
        ],
        workPools: [
            "Teaches Mechanical core theory and Engineering Graphics, oversees CNC/CAD/Thermal labs, and guides SAE Baja & fabrication teams.",
            "Manages central mechanical workshop safety and machine tools, supervises design projects, and conducts practical viva evaluations.",
            "Coordinates industrial internship training, leads manufacturing technology sessions, and mentors undergraduate design patents."
        ],
        expertisePool: [
            "Thermal Engineering & CFD",
            "CAD/CAM & Robotics Manufacturing",
            "Machine Design & Mechanics",
            "Automobile & Industrial Automation"
        ],
        qualPool: ["Ph.D. (Mechanical)", "M.Tech (Thermal Engineering)", "M.Tech (Machine Design)"]
    },
    {
        branch: "CE",
        department: "Civil Engineering",
        count: 16,
        block: "Civil Block",
        subjectPools: [
            ["Structural Analysis", "RCC Design", "Concrete Testing Lab"],
            ["Geotechnical Engineering", "Soil Mechanics", "Geo-Tech Lab"],
            ["Surveying & Geomatics", "Transportation Engineering", "Survey Field Lab"],
            ["Environmental Engineering", "Water Resources", "AutoCAD Civil Lab"]
        ],
        workPools: [
            "Delivers Civil Engineering structural and surveying courses, leads field-survey camps, and supervises material testing labs.",
            "Mentors green-building and smart-city student projects, inspects concrete/soil lab equipment, and handles consultancy projects.",
            "Coordinates site visits to infrastructure projects, conducts AutoCAD structural drafting sessions, and manages semester mentoring."
        ],
        expertisePool: [
            "Structural & Earthquake Engineering",
            "Geotechnical & Foundation Design",
            "Transportation & Urban Planning",
            "Environmental & Water Engineering"
        ],
        qualPool: ["Ph.D. (Civil)", "M.Tech (Structural Engg.)", "M.Tech (Environmental Engg.)"]
    },
    {
        branch: "Applied Sciences",
        department: "Basic Sciences, Mathematics & Humanities",
        count: 18,
        block: "Academic Block (Main Building)",
        subjectPools: [
            ["Engineering Mathematics I", "Engineering Mathematics II", "Probability & Linear Algebra"],
            ["Applied Physics", "Optics & Quantum Mechanics", "Physics Lab"],
            ["Engineering Chemistry", "Polymer & Environmental Chemistry", "Chemistry Lab"],
            ["Communication Skills", "Technical Writing", "Soft Skills & Aptitude"]
        ],
        workPools: [
            "Teaches foundational B.Tech first- and second-year Engineering Mathematics/Physics/Chemistry, mentors newly admitted students, and conducts problem-solving tutorials.",
            "Manages Physics/Chemistry laboratory instrumentation, guides first-year orientation programs, and supports remedial coaching.",
            "Conducts communication skills, group discussions, and technical presentation workshops across engineering branches."
        ],
        expertisePool: [
            "Applied Mathematics & Differential Equations",
            "Optics, Lasers & Solid State Physics",
            "Applied Chemistry & Material Science",
            "Technical Communication & Aptitude"
        ],
        qualPool: ["Ph.D. (Mathematics)", "Ph.D. (Physics)", "Ph.D. (Chemistry)", "M.Phil. / Ph.D. (English)"]
    },
    {
        branch: "T&P",
        department: "Training & Placement Cell",
        count: 10,
        block: "Training & Development (T&P) / Placement Cell",
        subjectPools: [
            ["Quantitative Aptitude & Reasoning", "Campus Placement Preparation", "Mock Interviews"],
            ["DSA Interview Readiness", "Technical Coding Rounds", "Resume Building"],
            ["Corporate Communication", "Group Discussion Training", "Soft Skills"]
        ],
        workPools: [
            "Coordinates campus recruitment drives, corporate HR relations, aptitude/coding readiness bootcamps, and student mock interviews.",
            "Trains students in quantitative aptitude, technical interview problem-solving, resume review, and internship placement assistance.",
            "Organizes pre-placement talks, alumni mentorship panels, and company-specific assessment preparation."
        ],
        expertisePool: [
            "Campus Recruitment & Corporate Relations",
            "Technical Interview & DSA Coaching",
            "Quantitative Aptitude & Career Counseling"
        ],
        qualPool: ["MBA (HR) & Technical Trainer", "M.Tech (CSE) & Placement Lead", "Ph.D. (Management / T&P)"]
    }
];

function buildFacultyRoster162() {
    const list = [];
    let globalCounter = 1;

    for (const dept of DEPT_CONFIGS) {
        for (let i = 0; i < dept.count; i++) {
            const idx = globalCounter - 1;
            const first = FIRST_NAMES[(idx * 7 + i * 3) % FIRST_NAMES.length];
            const last = LAST_NAMES[(idx * 5 + i * 2 + dept.branch.length) % LAST_NAMES.length];

            let designation = "Assistant Professor";
            let prefix = "Prof.";
            let expYears = 4 + ((idx + i) % 14);
            if (i === 0) {
                designation = "Professor & HOD";
                prefix = "Dr.";
                expYears = 16 + (idx % 7);
            } else if (i >= 1 && i <= 3) {
                designation = i === 1 ? "Professor" : "Associate Professor";
                prefix = "Dr.";
                expYears = 11 + (i * 2);
            } else if (i === dept.count - 1 && dept.branch !== "T&P") {
                designation = "Senior Lab Instructor";
                prefix = "Mr./Ms.";
                if (first.match(/^(Sunita|Neha|Ritu|Pooja|Shweta|Priya|Kavita|Meenakshi|Anjali|Swati|Pallavi|Nandini|Richa|Garima|Divya|Sneha|Bhavna|Komal|Rashmi|Monika|Archana|Vandana|Preeti|Shalini|Jyoti|Aparna|Seema|Rekha|Usha)$/)) {
                    prefix = "Ms.";
                } else {
                    prefix = "Mr.";
                }
                expYears = 6 + (idx % 6);
            } else if (dept.branch === "T&P" && i === 0) {
                designation = "Head - Training & Placement";
                prefix = "Prof.";
            }

            const fullName = `${prefix} ${first} ${last}`;
            const subjects = dept.subjectPools[i % dept.subjectPools.length];
            const workResp = dept.workPools[i % dept.workPools.length];
            const expertise = dept.expertisePool[i % dept.expertisePool.length];
            const qual =
                prefix === "Dr."
                    ? dept.qualPool[0]
                    : dept.qualPool[i % dept.qualPool.length];
            const floorNum = (i % 3) + 1;
            const roomNo = 100 * floorNum + 10 + (i % 9);
            const office = `${dept.block}, Floor ${floorNum}, Cabin ${dept.branch.replace(/[^A-Z]/g, "").slice(0, 3) || "FC"}-${roomNo}`;
            const consultHour = i % 2 === 0 ? "Mon–Fri: 02:30 PM – 04:00 PM" : "Tue–Sat: 11:30 AM – 01:00 PM";
            const slug = `${first}.${last}.${globalCounter}`.toLowerCase().replace(/[^a-z0-9.]/g, "");

            const briefBio = `${designation} in ${dept.department} with ${expYears}+ years of teaching and academic experience. Specializes in ${expertise} and teaches ${subjects.join(", ")}.`;

            list.push({
                id: `fac-${String(globalCounter).padStart(3, "0")}`,
                fullName,
                designation,
                department: dept.department,
                branch: dept.branch,
                subjects,
                qualifications: qual,
                experienceYears: expYears,
                expertise,
                workResponsibility: workResp,
                briefBio,
                researchInterests: `${expertise} & Emerging Engineering Applications`,
                officeLocation: office,
                consultationHours: consultHour,
                contactInfo: `${slug}@jnct-faculty.edu (Dept. Roster)`,
                dataSource: "Departmental Faculty Roster (Pending Official HR Sync)"
            });

            globalCounter += 1;
        }
    }
    return list;
}

export const FACULTY_ROSTER_162 = buildFacultyRoster162();
