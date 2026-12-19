# Toán 12 — Tổng hợp kiến thức trọng tâm Học kì I

> **Phạm vi ôn tập (SGK Kết nối tri thức):**
> 1. Chương I: Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số.
> 2. Chương II: Vectơ và hệ trục tọa độ trong không gian $Oxyz$.
> 3. Chương III: Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm.

---

## Chương I. Ứng dụng đạo hàm để khảo sát hàm số

### 1. Tính đơn điệu của hàm số
Cho hàm số $y = f(x)$ có đạo hàm trên khoảng $K$:
* Nếu $f'(x) \ge 0$ với mọi $x \in K$ và $f'(x) = 0$ chỉ tại một số hữu hạn điểm thì hàm số **đồng biến** trên $K$.
* Nếu $f'(x) \le 0$ với mọi $x \in K$ và $f'(x) = 0$ chỉ tại một số hữu hạn điểm thì hàm số **nghịch biến** trên $K$.

**Công thức nhanh cho các hàm hay gặp:**
* **Hàm bậc ba** $y = ax^3 + bx^2 + cx + d$ ($a \ne 0$):
  * Đồng biến trên $\mathbb{R} \Leftrightarrow \begin{cases} a > 0 \\ \Delta' = b^2 - 3ac \le 0 \end{cases}$
  * Nghịch biến trên $\mathbb{R} \Leftrightarrow \begin{cases} a < 0 \\ \Delta' = b^2 - 3ac \le 0 \end{cases}$
* **Hàm phân thức bậc nhất/bậc nhất** $y = \dfrac{ax + b}{cx + d}$ ($c \ne 0, ad - bc \ne 0$):
  * Đạo hàm: $y' = \dfrac{ad - bc}{(cx + d)^2}$.
  * Đồng biến trên từng khoảng xác định $\Leftrightarrow ad - bc > 0$; nghịch biến $\Leftrightarrow ad - bc < 0$.
  * *Lưu ý bẫy hay gặp:* Nếu yêu cầu đơn điệu trên khoảng $K$ thì **phải thêm điều kiện nghiệm mẫu $-\dfrac{d}{c} \notin K$** (không ghi đồng biến trên $\mathbb{R}\setminus\left\{-\frac{d}{c}\right\}$ hay dùng dấu hợp $\cup$).

### 2. Cực trị của hàm số
* Điểm $x_0$ là điểm **cực đại** nếu $f'(x)$ đổi dấu từ **dương $(+)$ sang âm $(-)$** khi qua $x_0$.
* Điểm $x_0$ là điểm **cực tiểu** nếu $f'(x)$ đổi dấu từ **âm $(-)$ sang dương $(+)$** khi qua $x_0$.
* Nghiệm **bội chẵn** của $f'(x) = 0$ không phải là điểm cực trị.
* **Hàm bậc ba** có 2 điểm cực trị khi và chỉ khi phương trình $y' = 0$ có 2 nghiệm phân biệt ($\Delta' = b^2 - 3ac > 0$).
  * *Đường thẳng đi qua 2 điểm cực trị:* Lấy $y$ chia cho $y'$, phần dư $r(x) = Ax + B$ chính là phương trình đường thẳng đi qua 2 cực trị.
  * *Khoảng cách giữa 2 hoành độ cực trị:* $|x_1 - x_2| = \sqrt{(x_1 + x_2)^2 - 4x_1 x_2}$.

### 3. Giá trị lớn nhất & Giá trị nhỏ nhất (GTLN – GTNN)
**Tìm GTLN, GTNN của $f(x)$ liên tục trên đoạn $[a; b]$:**
1. Tính $f'(x)$, tìm các nghiệm $x_i \in (a; b)$ của $f'(x) = 0$ (hoặc nơi $f'(x)$ không xác định).
2. Tính $f(a), f(b)$ và các giá trị $f(x_i)$.
3. Số lớn nhất là $\max_{[a;b]} f(x)$, số nhỏ nhất là $\min_{[a;b]} f(x)$.

**Ứng dụng thực tế (Kinh tế & Vật lí):**
* Doanh thu $R(x) = x \cdot p(x)$; Chi phí $C(x)$; **Lợi nhuận** $P(x) = R(x) - C(x)$.
* Chi phí trung bình: $\overline{C}(x) = \dfrac{C(x)}{x}$; Chi phí biên (tốc độ tăng chi phí): $C'(x)$.
* Chuyển động thẳng: vận tốc $v(t) = s'(t)$, gia tốc $a(t) = v'(t) = s''(t)$. Muốn tính **tổng quãng đường**, chia tại các mốc $v(t) = 0$ rồi cộng $|s(t_{k+1}) - s(t_k)|$.

### 4. Đường tiệm cận của đồ thị hàm số

| Loại tiệm cận | Điều kiện giới hạn | Lưu ý / Công thức nhanh |
| :--- | :--- | :--- |
| **Tiệm cận ngang** $y = y_0$ | $\lim\limits_{x \to +\infty} f(x) = y_0$ hoặc $\lim\limits_{x \to -\infty} f(x) = y_0$ | Hàm $y = \dfrac{ax+b}{cx+d}$ có TCN $y = \dfrac{a}{c}$ |
| **Tiệm cận đứng** $x = x_0$ | Ít nhất một trong 4 giới hạn một bên $\lim\limits_{x \to x_0^\pm} f(x) = \pm\infty$ | Nghiệm mẫu không bị triệt tiêu hết bởi tử |
| **Tiệm cận xiên** $y = ax + b$ ($a \ne 0$) | $\lim\limits_{x \to +\infty}[f(x)-(ax+b)] = 0$ hoặc $\lim\limits_{x \to -\infty}[f(x)-(ax+b)] = 0$ | $a = \lim\limits_{x\to\pm\infty}\dfrac{f(x)}{x}$, $b = \lim\limits_{x\to\pm\infty}[f(x)-ax]$ |

### 5. Tâm đối xứng & Nhận diện đồ thị
* **Hàm bậc ba** $y = ax^3 + bx^2 + cx + d$:
  * Tâm đối xứng là **điểm uốn** $I(x_0; y_0)$ với $y''(x_0) = 0 \Leftrightarrow x_0 = -\dfrac{b}{3a}$.
  * Nhánh cuối đi lên $\Rightarrow a > 0$; đi xuống $\Rightarrow a < 0$. Giao $Oy$ tại $(0; d)$.
* **Hàm $y = \dfrac{ax + b}{cx + d}$:** Tâm đối xứng là giao điểm 2 tiệm cận $I\left(-\dfrac{d}{c}; \dfrac{a}{c}\right)$. Hai trục đối xứng đi qua $I$ có hệ số góc $\pm 1$: $y = \pm(x - x_I) + y_I$.
* **Hàm $y = \dfrac{ax^2 + bx + c}{px + q} = Ax + B + \dfrac{k}{px + q}$:** Tâm đối xứng là giao điểm của tiệm cận đứng và tiệm cận xiên.

---

## Chương II. Vectơ và hệ trục tọa độ trong không gian $Oxyz$

### 1. Các quy tắc vectơ trong không gian
* **Quy tắc ba điểm:** $\overrightarrow{AB} + \overrightarrow{BC} = \overrightarrow{AC}$; quy tắc hiệu: $\overrightarrow{OB} - \overrightarrow{OA} = \overrightarrow{AB}$.
* **Quy tắc hình hộp:** Với hình hộp $ABCD.A'B'C'D'$ thì $\overrightarrow{AB} + \overrightarrow{AD} + \overrightarrow{AA'} = \overrightarrow{AC'}$.
* **Trung điểm $I$ của $AB$:** $\overrightarrow{MA} + \overrightarrow{MB} = 2\overrightarrow{MI}$ với mọi điểm $M$.
* **Trọng tâm $G$ của $\triangle ABC$:** $\overrightarrow{MA} + \overrightarrow{MB} + \overrightarrow{MC} = 3\overrightarrow{MG}$.
* **Trọng tâm $G$ của tứ diện $ABCD$:** $\overrightarrow{GA} + \overrightarrow{GB} + \overrightarrow{GC} + \overrightarrow{GD} = \overrightarrow{0}$.
* **Tích vô hướng:** $\overrightarrow{a}\cdot\overrightarrow{b} = |\overrightarrow{a}|\cdot|\overrightarrow{b}|\cdot\cos(\overrightarrow{a}, \overrightarrow{b})$. Công sinh bởi lực $\overrightarrow{F}$ làm vật dịch chuyển $\overrightarrow{d}$ là $A = \overrightarrow{F}\cdot\overrightarrow{d}$.

### 2. Tọa độ điểm & hình chiếu đặc biệt trong $Oxyz$
Với điểm $M(x; y; z)$ và $\overrightarrow{OM} = x\overrightarrow{i} + y\overrightarrow{j} + z\overrightarrow{k}$:

| Phép biến đổi của $M(x; y; z)$ | Hình chiếu vuông góc | Điểm đối xứng |
| :--- | :--- | :--- |
| Lên trục $Ox$ | $(x; 0; 0)$ | $(x; -y; -z)$ |
| Lên trục $Oy$ | $(0; y; 0)$ | $(-x; y; -z)$ |
| Lên trục $Oz$ | $(0; 0; z)$ | $(-x; -y; z)$ |
| Lên mặt phẳng $(Oxy)$ | $(x; y; 0)$ | $(x; y; -z)$ |
| Lên mặt phẳng $(Oyz)$ | $(0; y; z)$ | $(-x; y; z)$ |
| Lên mặt phẳng $(Oxz)$ | $(x; 0; z)$ | $(x; -y; z)$ |

### 3. Biểu thức tọa độ các phép toán vectơ
Cho $\overrightarrow{a} = (a_1; a_2; a_3)$, $\overrightarrow{b} = (b_1; b_2; b_3)$ và $A(x_A; y_A; z_A)$, $B(x_B; y_B; z_B)$:
* $\overrightarrow{AB} = (x_B - x_A;\; y_B - y_A;\; z_B - z_A)$ và $AB = \sqrt{(x_B - x_A)^2 + (y_B - y_A)^2 + (z_B - z_A)^2}$.
* **Tọa độ trung điểm $I$ của $AB$:** $I\left(\dfrac{x_A + x_B}{2};\; \dfrac{y_A + y_B}{2};\; \dfrac{z_A + z_B}{2}\right)$.
* **Tọa độ trọng tâm $G$ của $\triangle ABC$:** $G\left(\dfrac{x_A + x_B + x_C}{3};\; \dfrac{y_A + y_B + y_C}{3};\; \dfrac{z_A + z_B + z_C}{3}\right)$.
* **Tích vô hướng:** $\overrightarrow{a}\cdot\overrightarrow{b} = a_1 b_1 + a_2 b_2 + a_3 b_3$.
* **Vuông góc:** $\overrightarrow{a} \perp \overrightarrow{b} \Leftrightarrow a_1 b_1 + a_2 b_2 + a_3 b_3 = 0$.
* **Góc giữa hai vectơ:** $\cos(\overrightarrow{a}, \overrightarrow{b}) = \dfrac{a_1 b_1 + a_2 b_2 + a_3 b_3}{\sqrt{a_1^2 + a_2^2 + a_3^2}\cdot\sqrt{b_1^2 + b_2^2 + b_3^2}}$.
* **Diện tích tam giác $ABC$:** $S_{\triangle ABC} = \dfrac{1}{2}\sqrt{AB^2 \cdot AC^2 - (\overrightarrow{AB}\cdot\overrightarrow{AC})^2}$.

---

## Chương III. Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm

Cho mẫu số liệu ghép nhóm gồm $k$ nhóm $[a_1; a_2), [a_2; a_3), \dots, [a_k; a_{k+1})$ với tần số $m_1, m_2, \dots, m_k$, cỡ mẫu $n = m_1 + m_2 + \dots + m_k$, và giá trị đại diện $c_i = \dfrac{a_i + a_{i+1}}{2}$.

### 1. Khoảng biến thiên ($R$)
$$R = a_{k+1} - a_1$$
*(Lấy đầu mút phải của **nhóm cuối cùng có tần số khác $0$** trừ đi đầu mút trái của **nhóm đầu tiên có tần số khác $0$**).*

### 2. Tứ phân vị & Khoảng tứ phân vị ($\Delta_Q$)
* **Tứ phân vị thứ nhất $Q_1$:** Tìm nhóm đầu tiên $[a_p; a_{p+1})$ có tần số tích lũy $\ge \dfrac{n}{4}$:
  $$Q_1 = a_p + \dfrac{\dfrac{n}{4} - (m_1 + \dots + m_{p-1})}{m_p} \cdot (a_{p+1} - a_p)$$
* **Tứ phân vị thứ ba $Q_3$:** Tìm nhóm đầu tiên $[a_q; a_{q+1})$ có tần số tích lũy $\ge \dfrac{3n}{4}$:
  $$Q_3 = a_q + \dfrac{\dfrac{3n}{4} - (m_1 + \dots + m_{q-1})}{m_q} \cdot (a_{q+1} - a_q)$$
* **Khoảng tứ phân vị:** $\Delta_Q = Q_3 - Q_1 \ge 0$.
* **Ý nghĩa:** Đo mức độ phân tán của **nửa giữa ($50\%$ giữa)** mẫu số liệu, ít bị ảnh hưởng bởi các giá trị ngoại lệ/bất thường so với khoảng biến thiên $R$.

### 3. Số trung bình ($\overline{x}$), Phương sai ($s^2$) và Độ lệch chuẩn ($s$)
* **Số trung bình:**
  $$\overline{x} = \dfrac{m_1 c_1 + m_2 c_2 + \dots + m_k c_k}{n}$$
* **Phương sai** (dùng công thức 2 để bấm máy nhanh):
  $$s^2 = \dfrac{1}{n}\sum_{i=1}^{k} m_i (c_i - \overline{x})^2 = \dfrac{1}{n}\sum_{i=1}^{k} m_i c_i^2 - (\overline{x})^2$$
* **Độ lệch chuẩn:**
  $$s = \sqrt{s^2}$$
* **Lưu ý nhanh:**
  * Phương sai và độ lệch chuẩn **càng nhỏ** thì mẫu số liệu **càng đồng đều** (ít phân tán/ít chênh lệch hơn).
  * Nếu nhân tất cả tần số $m_i$ lên cùng một số dương $k$ (giữ nguyên các nhóm) thì $\overline{x}, s^2, s$ **không thay đổi**.