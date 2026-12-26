// 消防員超勤時數計算系統

// 班別起始日期（使用 new Date(year, month-1, day) 避免時區問題）
const SHIFT_START_DATES = {
    '甲班': new Date(2026, 0, 2),  // 2026/01/02
    '乙班': new Date(2026, 0, 1)   // 2026/01/01
};

// 各年度每月上班天數（依據人事行政總處行事曆），新年度請在此新增
const WORKDAYS_PER_MONTH = {
    2026: {
        1: 20,  // 1月：20天
        2: 14,  // 2月：14天
        3: 22,  // 3月：22天
        4: 20,  // 4月：20天
        5: 20,  // 5月：20天
        6: 21,  // 6月：21天
        7: 23,  // 7月：23天
        8: 21,  // 8月：21天
        9: 20,  // 9月：20天
        10: 20, // 10月：20天
        11: 21, // 11月：21天
        12: 22  // 12月：22天
    },
    2027: {
        1: 20,  // 1月：20天
        2: 15,  // 2月：15天
        3: 22,  // 3月：22天
        4: 19,  // 4月：19天
        5: 21,  // 5月：21天
        6: 21,  // 6月：21天
        7: 22,  // 7月：22天
        8: 22,  // 8月：22天
        9: 20,  // 9月：20天
        10: 19, // 10月：19天
        11: 22, // 11月：22天
        12: 21 // 12月：21天
    }
};

/**
 * 取得某年某月的上班天數，沒有該年度資料時回傳 0
 */
function getMonthlyWorkDays(year, month) {
    return WORKDAYS_PER_MONTH[year]?.[month] || 0;
}

// 各班別2026年每月應上班天數（隔日勤務制）
// 甲班起始日：2026/01/02，乙班起始日：2026/01/01
const SHIFT_WORKDAYS_2026 = {
    '甲班': {
        1: 15, 2: 14, 3: 16, 4: 15, 5: 15, 6: 15,
        7: 16, 8: 15, 9: 15, 10: 16, 11: 15, 12: 15
        // 全年總計：182天
    },
    '乙班': {
        1: 16, 2: 14, 3: 15, 4: 15, 5: 16, 6: 15,
        7: 15, 8: 16, 9: 15, 10: 15, 11: 15, 12: 16
        // 全年總計：183天
    }
};

// 各姓名對應的時薪（依據115年12月份超勤加班費印領清冊）
const HOURLY_RATE = {
    '黃思凱': 360,
    '沈肇宇': 347,
    '陳詣洲': 347,
    '李志君': 319,
    '陳軍豪': 345,
    '孔銀貴': 345,
    '張簡維昕': 319,
    '羅聖凱': 221,
    '王嘉瑄': 243,
    '曹嘉豪': 217,
    '林裕璋': 257,
    '簡詮翰': 262,
    '邱騰興': 262,
    '陳濬澤': 262,
    '凃仁傑': 281,
    '凃安鎮': 291,
    '邱宏邑': 304,
    '彭婕楹': 262,
    '郭慶豐': 194,
    '葉沛祥': 214,
    '蘇珈伊': 191,
    '許智堯': 235,
    '黃啟豐': 267,
    '許宗勳': 276,
    '劉政宏': 316,
    '黃士瑋': 316,
    '陳宇明': 316
};

// 固定的查詢年份，換年度時修改這裡（並在 WORKDAYS_PER_MONTH 新增該年度資料）
const QUERY_YEAR = 2027;

// 每月超勤費用上限（元）
const OVERTIME_PAY_LIMIT = 19000;

// DOM 元素
const form = document.getElementById('overtimeForm');
const resultSection = document.getElementById('resultSection');

// 設定預設月份為當月
window.addEventListener('DOMContentLoaded', () => {
    // 設定預設月份：查詢年度內為當月，年度開始前為1月，年度結束後為12月
    const today = new Date();
    const yearDiff = today.getFullYear() - QUERY_YEAR;
    const defaultMonth = yearDiff < 0 ? 1 : yearDiff > 0 ? 12 : today.getMonth() + 1;

    document.getElementById('queryYearLabel').textContent = QUERY_YEAR;
    const monthSelect = document.getElementById('queryMonthNum');
    monthSelect.value = String(defaultMonth).padStart(2, '0');

    // 初始化顯示當月基本工時
    updateBaseHoursDisplay();

    // 監聽月份變更
    monthSelect.addEventListener('change', () => {
        updateBaseHoursDisplay();
        updateShiftWorkDaysDisplay();
    });

    // 初始化 AI 幫算請假組合
    initLeaveAssistant();

    // 監聽班別變更
    const shiftSelect = document.getElementById('shift');
    shiftSelect.addEventListener('change', updateShiftWorkDaysDisplay);
});

/**
 * 取得選取的年月，格式為 YYYY-MM
 */
function getQueryMonth() {
    return `${QUERY_YEAR}-${document.getElementById('queryMonthNum').value}`;
}

/**
 * 更新基本工時顯示
 */
function updateBaseHoursDisplay() {
    const queryMonth = getQueryMonth();
    if (!queryMonth) return;

    const [year, month] = queryMonth.split('-').map(Number);
    const baseHours = calculateBaseHours(year, month);
    const workDays = getMonthlyWorkDays(year, month);
    const daysInMonth = new Date(year, month, 0).getDate();
    const holidayDays = daysInMonth - workDays;

    // 顯示基本工時
    document.getElementById('baseHoursValue').textContent = baseHours;
    document.getElementById('baseHoursDetail').textContent =
        `${year}年${month}月：${daysInMonth}天 - ${holidayDays}天例假日 = ${workDays}天 × 8小時`;
    document.getElementById('baseHoursDisplay').classList.remove('hidden');
}

/**
 * 更新該班該月應上班天數顯示
 */
function updateShiftWorkDaysDisplay() {
    const shift = document.getElementById('shift').value;
    const queryMonth = getQueryMonth();

    // 如果班別或月份未選擇，隱藏顯示區域
    if (!shift || !queryMonth) {
        document.getElementById('shiftWorkDaysDisplay').classList.add('hidden');
        return;
    }

    const [year, month] = queryMonth.split('-').map(Number);
    const shiftWorkDays = calculateShiftWorkDays(shift, year, month);

    // 顯示該班該月應上班天數
    document.getElementById('shiftWorkDaysValue').textContent = shiftWorkDays;
    document.getElementById('shiftWorkDaysDetail').textContent =
        `${shift}在${year}年${month}月應上班天數`;
    document.getElementById('shiftWorkDaysDisplay').classList.remove('hidden');
}

// 表單提交處理
form.addEventListener('submit', (e) => {
    e.preventDefault();
    calculateOvertime();
});

/**
 * 計算某個班別在某個月份的上班天數
 * @param {string} shift - 班別（甲班或乙班）
 * @param {number} year - 年份
 * @param {number} month - 月份（1-12）
 * @returns {number} - 該班該月的上班天數
 */
function calculateShiftWorkDays(shift, year, month) {
    const startDate = SHIFT_START_DATES[shift];
    if (!startDate) return 0;

    const daysInMonth = new Date(year, month, 0).getDate();
    let workDays = 0;

    for (let day = 1; day <= daysInMonth; day++) {
        const currentDate = new Date(year, month - 1, day);

        // 計算從起始日到當前日期的天數差
        const diffTime = currentDate - startDate;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

        // 起始日是上班日（第0天），之後每隔一天上班
        // 如果天數差是偶數（0, 2, 4...），則是上班日
        if (diffDays >= 0 && diffDays % 2 === 0) {
            workDays++;
        }
    }

    return workDays;
}

/**
 * 計算某個月份的基本工時
 * 公式：上班天數 × 8小時
 * @param {number} year - 年份
 * @param {number} month - 月份（1-12）
 * @returns {number} - 基本工時
 */
function calculateBaseHours(year, month) {
    // 只支援已建立行事曆資料的年度
    if (!WORKDAYS_PER_MONTH[year]) {
        console.warn(`暫不支援 ${year} 年的基本工時計算，使用預設值`);
        return 0;
    }

    // 從對照表取得該月份的上班天數
    const workDays = getMonthlyWorkDays(year, month);

    // 基本工時 = 上班天數 × 8小時
    return workDays * 8;
}

/**
 * 計算某個日期是否為上班日
 * @param {Date} date - 要檢查的日期
 * @param {string} shift - 班別（甲班或乙班）
 * @returns {boolean} - 是否為上班日
 */
function isWorkDay(date, shift) {
    const startDate = SHIFT_START_DATES[shift];
    const diffTime = date - startDate;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    // 起始日是上班日（第0天），之後每隔一天上班
    // 如果日期差是偶數（0, 2, 4...），則是上班日
    return diffDays >= 0 && diffDays % 2 === 0;
}

/**
 * 計算日期區間內的上班天數
 * @param {Date} startDate - 開始日期
 * @param {Date} endDate - 結束日期
 * @param {string} shift - 班別
 * @returns {number} - 上班天數
 */
function calculateWorkDays(startDate, endDate, shift) {
    let workDays = 0;
    const current = new Date(startDate);

    while (current <= endDate) {
        if (isWorkDay(current, shift)) {
            workDays++;
        }
        current.setDate(current.getDate() + 1);
    }

    return workDays;
}

// 推薦請假組合時，請完後剩餘時數的上限（下限為 0）
const MAX_REMAINING_AFTER_LEAVE = 10;

/**
 * 列出休假與補休（外宿）的所有搭配，使請完後剩餘時數介於 0～10 小時
 * 休假一天計 8 小時、補休（外宿）一天計 12 小時，其餘勤務時數會從超勤扣除
 * @param {number} remainingHours - 目前剩餘時數
 * @param {number} dutyHours - 每班勤務時數
 * @param {number} maxDays - 最多可再請天數（目前實際上班天數）
 * @returns {Array<{vacation: number, comp: number, remaining: number}>} - 依總天數由少到多排序
 */
function findLeaveOptions(remainingHours, dutyHours, maxDays) {
    const options = [];
    for (let vacation = 0; vacation <= maxDays; vacation++) {
        for (let comp = 0; vacation + comp <= maxDays; comp++) {
            const remaining = remainingHours - vacation * (dutyHours - 8) - comp * (dutyHours - 12);
            if (remaining >= 0 && remaining <= MAX_REMAINING_AFTER_LEAVE) {
                options.push({ vacation, comp, remaining });
            }
        }
    }
    return options.sort((a, b) => (a.vacation + a.comp) - (b.vacation + b.comp) || b.vacation - a.vacation);
}

/**
 * 計算還可以再請幾天假（單一假別），請完後剩餘時數仍大於 0
 * @param {number} remainingHours - 目前剩餘時數
 * @param {number} hoursPerDay - 每多請一天會減少的超勤時數
 * @param {number} maxDays - 最多可請天數（目前實際上班天數）
 * @returns {{days: number, remaining: number}} - 可請天數與請完後的剩餘時數
 */
function calculateExtraLeave(remainingHours, hoursPerDay, maxDays) {
    if (remainingHours <= 0) return { days: 0, remaining: 0 };
    const days = Math.min(maxDays, Math.ceil(remainingHours / hoursPerDay) - 1);
    return { days: days, remaining: remainingHours - days * hoursPerDay };
}

/**
 * 計算可報支超勤時數 = 費用上限 / 時薪，無條件進位（同印領清冊的 D 欄）
 */
function calculateClaimableHours(hourlyRate) {
    return hourlyRate > 0 ? Math.ceil(OVERTIME_PAY_LIMIT / hourlyRate) : 0;
}

/**
 * 主要計算函數
 */
function calculateOvertime() {
    // 取得表單數據
    const name = document.getElementById('name').value;
    const shift = document.getElementById('shift').value;
    const queryMonth = getQueryMonth();
    const dutyHours = parseInt(document.getElementById('dutyHours').value);

    // 取得各種請假天數
    const rotationDays = parseInt(document.getElementById('rotationDays').value) || 0;
    const vacationDays = parseInt(document.getElementById('vacationDays').value) || 0;
    const compensatoryDays = parseInt(document.getElementById('compensatoryDays').value) || 0;
    const overnightDays = parseInt(document.getElementById('overnightDays').value) || 0;

    // 驗證必填欄位
    if (!name || !shift || !dutyHours || !queryMonth) {
        alert('請填寫所有必填欄位！');
        return;
    }

    // 解析年月
    const [year, month] = queryMonth.split('-').map(Number);

    // 沒有該年度行事曆資料時不計算，避免基本工時為 0 而算出錯誤結果
    if (!WORKDAYS_PER_MONTH[year]) {
        alert(`尚未建立 ${year} 年的行事曆資料，無法計算！`);
        return;
    }

    // 計算該月的第一天和最後一天
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    // 計算基本工時
    const baseHours = calculateBaseHours(year, month);
    const workDaysInMonth = getMonthlyWorkDays(year, month);

    const baseHoursCalculationInfo = `${year}年${month}月基本工時：${workDaysInMonth}天上班日 × 8小時 = ${baseHours}小時`;

    // 計算該班該月應上班天數
    const totalWorkDays = calculateWorkDays(startDate, endDate, shift);

    // 計算總請假天數
    const totalLeaveDays = rotationDays + vacationDays + compensatoryDays + overnightDays;

    // 計算實際上班天數
    const actualWorkDays = Math.max(0, totalWorkDays - totalLeaveDays);

    // 使用新的超勤時數計算公式
    // 超勤時數 = (上班天數 - 輪休天數 - 休假天數 - 補休天數 - 外宿) * 勤務時間 + 休假天數 * 8 + 外宿 * 12 + 補休天數 * 12 - 當月基本工時
    const overtimeHours = Math.max(0,
        (totalWorkDays - rotationDays - vacationDays - compensatoryDays - overnightDays) * dutyHours
        + vacationDays * 8
        + overnightDays * 12
        + compensatoryDays * 12
        - baseHours
    );

    // 取得該人員的時薪
    const hourlyRate = HOURLY_RATE[name] || 0;

    // 計算原始超勤費用
    const totalOvertimePay = overtimeHours * hourlyRate;

    // 超勤費用不超過上限
    const overtimePay = Math.min(totalOvertimePay, OVERTIME_PAY_LIMIT);

    // 可報支超勤時數（每月可報支的上限）
    const claimableHours = calculateClaimableHours(hourlyRate);

    // 剩餘時數 = 超勤時數 - 可報支超勤時數
    const remainingHours = Math.max(0, overtimeHours - claimableHours);

    // 還可請假天數：休假一天計 8 小時、補休（外宿）一天計 12 小時，其餘勤務時數會從超勤扣除
    const extraVacation = calculateExtraLeave(remainingHours, dutyHours - 8, actualWorkDays);
    const extraComp = calculateExtraLeave(remainingHours, dutyHours - 12, actualWorkDays);

    // 計算總工作時數（用於顯示）
    const totalHours = actualWorkDays * dutyHours;

    // 顯示結果
    displayResults({
        name: name,
        workDays: actualWorkDays,
        totalHours: totalHours,
        overtimeHours: overtimeHours,
        claimableHours: claimableHours,
        hourlyRate: hourlyRate,
        overtimePay: overtimePay,
        remainingHours: remainingHours,
        extraVacation: extraVacation,
        extraComp: extraComp,
        leaveDays: totalLeaveDays,
        rotationDays: rotationDays,
        vacationDays: vacationDays,
        compensatoryDays: compensatoryDays,
        overnightDays: overnightDays,
        baseHours: baseHours,
        baseHoursCalculationInfo: baseHoursCalculationInfo,
        dutyHours: dutyHours,
        shift: shift,
        startDate: startDate,
        endDate: endDate,
        totalWorkDays: totalWorkDays
    });
}

/**
 * 顯示計算結果
 * @param {Object} data - 計算結果數據
 */
function displayResults(data) {
    // 更新結果數字
    animateNumber('overtimeResult', data.overtimeHours);
    animateNumber('claimableHoursResult', data.claimableHours);
    animateNumber('hourlyRateResult', data.hourlyRate);
    animateNumber('overtimePayResult', Math.round(data.overtimePay));
    animateNumber('remainingHoursResult', Math.round(data.remainingHours * 10) / 10);
    animateNumber('monthlyOvertimeResult', data.overtimeHours);

    // 更新剩餘時數的選擇
    document.getElementById('extraVacationResult').textContent = data.extraVacation.days;
    document.getElementById('extraVacationNote').textContent = `請完剩餘 ${data.extraVacation.remaining} 小時`;
    document.getElementById('extraCompResult').textContent = data.extraComp.days;
    document.getElementById('extraCompNote').textContent = `請完剩餘 ${data.extraComp.remaining} 小時`;

    // 更新計算說明
    const details = document.getElementById('calculationDetails');
    const dateRange = `${formatDate(data.startDate)} 至 ${formatDate(data.endDate)}`;

    // 建立請假明細
    let leaveDetails = '';
    if (data.leaveDays > 0) {
        const items = [];
        if (data.rotationDays > 0) items.push(`輪休${data.rotationDays}天`);
        if (data.vacationDays > 0) items.push(`休假${data.vacationDays}天`);
        if (data.compensatoryDays > 0) items.push(`補休${data.compensatoryDays}天`);
        if (data.overnightDays > 0) items.push(`外宿${data.overnightDays}天`);
        leaveDetails = `<p><strong>請假明細：</strong>${items.join('、')} (合計 ${data.leaveDays} 天)</p>`;
    }

    // 超勤時數計算公式說明
    const overtimeFormula = `
        <p class="font-semibold text-purple-600 mt-2"><strong>超勤時數計算：</strong></p>
        <p class="ml-4 text-sm">
            (${data.totalWorkDays} - ${data.rotationDays} - ${data.vacationDays} - ${data.compensatoryDays} - ${data.overnightDays}) × ${data.dutyHours}
            + ${data.vacationDays} × 8
            + ${data.overnightDays} × 12
            + ${data.compensatoryDays} × 12
            - ${data.baseHours}
            = ${data.overtimeHours} 小時
        </p>
    `;

    details.innerHTML = `
        <p><strong>姓名：</strong>${data.name}</p>
        <p><strong>查詢期間：</strong>${dateRange}</p>
        <p><strong>班別：</strong>${data.shift}</p>
        <p><strong>勤務時間：</strong>每班 ${data.dutyHours} 小時</p>
        <p><strong>期間內應上班天數：</strong>${data.totalWorkDays} 天</p>
        ${leaveDetails}
        <p><strong>實際上班天數：</strong>${data.workDays} 天</p>
        <p class="text-indigo-600"><strong>基本工時計算：</strong>${data.baseHoursCalculationInfo}</p>
        <p><strong>總工作時數：</strong>${data.workDays} 天 × ${data.dutyHours} 小時/天 = ${data.totalHours} 小時</p>
        ${overtimeFormula}
    `;

    // 顯示結果區塊
    resultSection.classList.remove('hidden');

    // 平滑滾動到結果區
    setTimeout(() => {
        resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);
}

/**
 * 數字動畫效果
 * @param {string} elementId - 元素ID
 * @param {number} targetValue - 目標數值
 */
function animateNumber(elementId, targetValue) {
    const element = document.getElementById(elementId);
    const duration = 800; // 動畫持續時間（毫秒）
    const steps = 30; // 動畫步驟數
    const stepValue = targetValue / steps;
    const stepDuration = duration / steps;

    let currentValue = 0;
    let currentStep = 0;

    const timer = setInterval(() => {
        currentStep++;
        currentValue += stepValue;

        if (currentStep >= steps) {
            currentValue = targetValue;
            clearInterval(timer);
        }

        element.textContent = Math.round(currentValue);
    }, stepDuration);
}

/**
 * 格式化日期顯示
 * @param {Date} date - 日期物件
 * @returns {string} - 格式化後的日期字串
 */
function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}/${month}/${day}`;
}

// 防止表單重複提交
let isCalculating = false;
form.addEventListener('submit', (e) => {
    if (isCalculating) {
        e.preventDefault();
        return;
    }
    isCalculating = true;
    setTimeout(() => {
        isCalculating = false;
    }, 1000);
});

/**
 * 初始化 AI 幫算請假組合，條件沿用上方表單
 */
function initLeaveAssistant() {
    // 點一下展開並計算，再點一下收起
    document.getElementById('aiButton').addEventListener('click', () => {
        const willOpen = document.getElementById('aiResult').classList.contains('hidden');
        if (willOpen) showLeavePlan();
        setLeavePlanOpen(willOpen);
    });

    // 條件變更後收起舊結果，避免誤看
    ['name', 'queryMonthNum', 'shift', 'dutyHours', 'rotationDays'].forEach(id => {
        document.getElementById(id).addEventListener('change', () => setLeavePlanOpen(false));
    });
}

/**
 * 展開或收起請假組合
 */
function setLeavePlanOpen(open) {
    document.getElementById('aiResult').classList.toggle('hidden', !open);
    document.getElementById('aiButton').setAttribute('aria-expanded', String(open));
    document.getElementById('aiToggleLabel').textContent = open ? '▲ 收起' : '▼ 展開';
}

/**
 * 依姓名、月份、班別列出請完後剩餘 0～10 小時的請假組合
 */
function showLeavePlan() {
    const name = document.getElementById('name').value;
    const shift = document.getElementById('shift').value;
    const month = Number(document.getElementById('queryMonthNum').value);
    // 每月固定至少輪休 1 天，表單未填時以 1 天計算
    const rotationDays = Number(document.getElementById('rotationDays').value) || 1;
    const dutyHours = Number(document.getElementById('dutyHours').value);
    const result = document.getElementById('aiResult');

    if (!name || !shift) {
        result.innerHTML = '<p class="text-red-600 font-semibold">請先選擇姓名和班別。</p>';
        return;
    }

    const hourlyRate = HOURLY_RATE[name];
    const claimableHours = calculateClaimableHours(hourlyRate);
    const workDays = calculateShiftWorkDays(shift, QUERY_YEAR, month) - rotationDays;
    const overtimeHours = workDays * dutyHours - calculateBaseHours(QUERY_YEAR, month);
    const remainingHours = overtimeHours - claimableHours;
    const options = findLeaveOptions(remainingHours, dutyHours, workDays);

    const summary = `
        <p class="text-gray-700 mb-4">
            <strong>${name}</strong>，${QUERY_YEAR}年${month}月${shift}，時薪 <strong>${hourlyRate}</strong> 元。
            輪休 ${rotationDays} 天後，超勤 ${Math.max(0, overtimeHours)} 小時，可報支 ${claimableHours} 小時，
            剩餘 <strong>${Math.max(0, remainingHours)}</strong> 小時。
        </p>`;

    if (remainingHours < 0) {
        result.innerHTML = summary + '<p class="text-red-600 font-semibold">超勤時數未達可報支上限，再請假會減少超勤費用。</p>';
        return;
    }
    if (options.length === 0) {
        result.innerHTML = summary + '<p class="text-red-600 font-semibold">沒有符合的請假組合。</p>';
        return;
    }

    const rows = options.map(({ vacation, comp, remaining }, i) => `
        <tr class="border-t border-gray-200 ${i === 0 ? 'bg-teal-50 font-semibold' : ''}">
            <td class="py-2">${rotationDays} 天</td>
            <td class="py-2">${vacation} 天</td>
            <td class="py-2">${comp} 天</td>
            <td class="py-2">${rotationDays + vacation + comp} 天</td>
            <td class="py-2 text-teal-700 font-bold">${remaining} 小時</td>
        </tr>`).join('');
    result.innerHTML = summary + `
        <p class="font-semibold text-gray-800 mb-2">共有 ${options.length} 種請法，任選一種（最上面的請假天數最少）：</p>
        <table class="w-full text-center text-gray-700">
            <thead><tr class="text-sm text-gray-500">
                <th class="py-2">輪休</th><th class="py-2">休假</th><th class="py-2">補休（外宿）</th><th class="py-2">共請</th><th class="py-2">剩餘時數</th>
            </tr></thead>
            <tbody>${rows}</tbody>
        </table>`;
}
