import { CONTACT_EMAIL, OPERATOR_NAME } from './operator';
import type { LegalDocument } from './types';

const EFFECTIVE_DATE = '2027년 1월 6일';

function PrivacyPolicyBody() {
  return (
    <>
      <p className="text-sm text-muted-foreground">시행일: {EFFECTIVE_DATE}</p>

      <p className="mt-4">
        말랑 가계부(이하 &lsquo;서비스&rsquo;)의 운영자는 이용자의 개인정보를 소중하게
        생각하며,「개인정보 보호법」및「정보통신망 이용촉진 및 정보보호 등에 관한 법률」등 관련
        법령을 준수합니다. 본 개인정보처리방침은 서비스가 어떤 정보를 어떤 목적으로 수집·이용하며,
        이용자가 어떤 권리를 행사할 수 있는지 안내합니다.
      </p>

      <h2 className="mt-8 text-lg font-semibold">1. 수집하는 개인정보 항목 및 수집 방법</h2>

      <h3 className="mt-4 font-semibold">가. 회원가입 및 로그인 시</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>Google 계정으로 로그인하는 경우</strong>: 이메일 주소, 이름, 프로필 사진 URL, 계정
          고유 식별자(uid)
        </li>
        <li>
          <strong>Apple 계정으로 로그인하는 경우</strong>: 이메일 주소, 이름, 계정 고유 식별자(uid).
          Apple 로그인 화면에서 &lsquo;나의 이메일 가리기&rsquo;를 선택하면 실제 이메일 대신 Apple이
          발급한 전달용 이메일 주소가 수집됩니다.
        </li>
        <li>
          <strong>수집 방법</strong>: Google 또는 Apple 로그인 시 이용자가 동의한 범위 내에서 자동
          수집
        </li>
        <li>
          서비스는 Google·Apple 로그인 외의 별도 로그인 방식(이메일/비밀번호, 전화번호 등)을
          사용하지 않으며, 비밀번호 등 인증 정보를 직접 저장하지 않습니다.
        </li>
      </ul>

      <h3 className="mt-4 font-semibold">나. 서비스 이용 과정에서</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>커플 연결 정보</strong>: 커플 식별자, 초대 코드, 커플 구성원 식별자
        </li>
        <li>
          <strong>가계부 정보</strong>: 이용자가 입력한 거래 금액, 카테고리, 메모, 거래일자, 작성자
          식별자
        </li>
        <li>
          <strong>가계부 점검용 거래 명세 이미지</strong>: 가계부 점검(결산) 기능에서 이용자가 직접
          첨부하는 카드·계좌 거래 명세 캡처 이미지. 해당 이미지에는 가맹점명, 거래금액, 거래일시,
          일부 마스킹된 카드·계좌 번호 등 금융거래 정보가 포함될 수 있습니다. 이 이미지는 내역 자동
          인식(OCR)·분석 목적으로만 처리되며, 점검 완료 시 즉시 삭제됩니다(아래 3조·6조 참고).
        </li>
        <li>
          <strong>의견 보내기</strong>: 이용자가 「의견 보내기」로 제출한 의견·오류 내용, 답장받을
          이메일(선택), 첨부한 스크린샷(선택), 제출 시점의 기기·앱 정보(이용 환경, 브라우저 정보, 앱
          버전, 화면 크기, 직전에 보던 화면 경로)
        </li>
        <li>
          <strong>푸시 알림 토큰</strong>: 푸시 알림 수신 동의 시 발급되는 기기 식별 토큰(FCM 토큰)
        </li>
      </ul>

      <h3 className="mt-4 font-semibold">다. 자동으로 수집되는 정보</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          인증 세션 쿠키(<code>uandi-auth</code>) — 로그인 상태 및 커플 연결 여부 식별
        </li>
        <li>
          서비스 이용 과정에서 발생하는 접속 로그, 오류 로그, IP 주소, 브라우저/기기 정보(OS, 앱
          버전)
        </li>
        <li>
          <strong>서비스 이용 기록(선택)</strong>: 이용자가 「이용 기록 보내기」에 동의한 경우에만
          수집합니다. 방문한 화면, 주요 기능 사용 여부(가입, 커플 연결, 가계부 내역 추가 건수와 추가
          경로, 연간 목표 생성, 의견 보내기 제출과 그 유형, 달력 보기, 정기 발생·예산·현금흐름 설정,
          예상 내역 확인, 콕 찌르기 전송, 말랑이 대화 이용 등 가계부 기능별 사용 여부와 화면·말랑이
          중 사용 경로), 이용 환경(웹·Android·iOS), 서비스 내부 회원 식별자(uid), 분석용 쿠키·기기
          식별자 — Google Analytics를 통해 수집합니다. 가계부 금액·메모·카테고리 이름, 말랑이와 나눈
          대화 내용, 사진, 이메일·이름 등은 분석 목적으로 전송하지 않습니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">2. 개인정보의 처리 목적</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>회원 식별 및 로그인 상태 유지</li>
        <li>커플 연결 기능 제공 (초대 코드 발급·검증)</li>
        <li>가계부 등 핵심 서비스 기능 제공</li>
        <li>
          AI 기반 부가 기능 제공 (가계부 자동 분류, 태그 추천, 지출 분석, 점검 시 첨부한 거래 명세
          이미지의 자동 인식(OCR)·내역 추출 등)
        </li>
        <li>푸시 알림 발송 (이용자가 동의한 경우에 한함)</li>
        <li>서비스 운영 및 오류 대응, 보안 위협 대응</li>
        <li>
          서비스 이용 통계 분석 및 기능 개선 (이용자가 「이용 기록 보내기」에 동의한 경우에 한함)
        </li>
        <li>이용자 문의 응대, 의견 보내기로 접수된 오류 확인 및 서비스 개선</li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">3. 개인정보의 보유 및 이용기간</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>회원이 서비스를 이용하는 동안 또는 회원 탈퇴 시까지 보유합니다.</li>
        <li>
          <strong>가계부 점검용 거래 명세 이미지</strong>는 해당 월의 점검을 완료하는 즉시 파일
          저장소(Storage)에서 삭제합니다. 점검을 완료하지 않아 방치된 이미지도 최대 30일 이내에
          자동으로 삭제되며, 이용자가 직접 삭제하거나 회원 탈퇴 시에도 함께 파기됩니다.
          인식(OCR)으로 추출된 가계부 내역(텍스트)은 이용자가 저장을 확정한 경우에 한해 일반 가계부
          정보로 보관됩니다.
        </li>
        <li>
          <strong>서비스 이용 기록</strong>은 Google Analytics에서 마지막 이용일부터 최대 14개월간
          보관한 뒤 삭제됩니다. 「이용 기록 보내기」를 끄면 그때부터 새로 수집하지 않습니다.
        </li>
        <li>
          <strong>의견 보내기 기록</strong>(내용·답장 이메일·스크린샷·기기 정보)은 문의 처리와 오류
          확인을 위해 접수일로부터 1년간 보관한 뒤 파기하며, 회원 탈퇴 시에도 같은 기간 보관합니다.
        </li>
        <li>
          회원 탈퇴 시 이용자의 계정 정보는 지체 없이 파기합니다. 단, 커플로 연결된 상대방이 함께
          이용 중인 콘텐츠(가계부 내역 등)는 상대방의 이용에 영향을 주지 않는 범위 내에서
          처리됩니다(아래 7조 참고).
        </li>
        <li>
          관련 법령에 따라 보존이 요구되는 경우, 해당 기간 동안 별도로 보관 후 파기합니다.
          통신비밀보호법에 따라 서비스 방문 기록은 최대 3개월간 보관될 수 있습니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">4. 개인정보의 제3자 제공 및 처리위탁</h2>
      <p>
        서비스는 이용자의 동의 없이 개인정보를 제3자에게 제공하지 않습니다. 다음의 경우에 한하여
        예외로 합니다.
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li>이용자의 사전 동의를 받은 경우</li>
        <li>법령에 근거하거나 수사기관의 적법한 요청이 있는 경우</li>
      </ul>

      <p className="mt-3">
        안정적인 서비스 제공을 위해 아래와 같이 개인정보 처리 업무를 위탁하고 있습니다.
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm border border-border">
          <thead className="bg-muted">
            <tr>
              <th className="px-3 py-2 text-left border-b border-border">수탁업체</th>
              <th className="px-3 py-2 text-left border-b border-border">위탁 업무 내용</th>
              <th className="px-3 py-2 text-left border-b border-border">처리 위치</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-3 py-2 border-b border-border">Google LLC (Firebase)</td>
              <td className="px-3 py-2 border-b border-border">
                인증(Authentication), 데이터베이스(Firestore), 파일 저장소(Storage), 푸시 알림(FCM),
                서비스 이용 통계 분석(Google Analytics, 동의한 경우)
              </td>
              <td className="px-3 py-2 border-b border-border">미국·아시아 등 Google Cloud 리전</td>
            </tr>
            <tr>
              <td className="px-3 py-2 border-b border-border">Vercel Inc.</td>
              <td className="px-3 py-2 border-b border-border">
                웹 호스팅 및 콘텐츠 전송, AI 기능 등의 요청을 처리하는 서버 운영
              </td>
              <td className="px-3 py-2 border-b border-border">미국</td>
            </tr>
            <tr>
              <td className="px-3 py-2">OpenAI, L.L.C.</td>
              <td className="px-3 py-2">
                AI 기반 가계부 분류·태그 추천·지출 분석 및 점검 시 첨부한 거래 명세 이미지의 자동
                인식(OCR)·내역 추출 처리
              </td>
              <td className="px-3 py-2">미국</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="mt-3">
        위 수탁업체는 위탁받은 업무 수행에 필요한 최소한의 정보만 처리하며, 각 사업자의 약관 및
        개인정보 보호정책에 따라 안전하게 관리됩니다. OpenAI API의 경우 운영자가 가계부 텍스트
        정보(가계부 항목, 분석 요청 등)와 함께{' '}
        <strong>이용자가 점검 기능에서 첨부한 거래 명세 이미지</strong>를 자동 인식(OCR)·분석
        목적으로 전송하며, OpenAI의 정책상 API 호출 데이터는 모델 학습에 이용되지 않습니다.
      </p>

      <h2 className="mt-8 text-lg font-semibold">5. 국외 이전에 관한 사항</h2>
      <p>
        서비스는 해외 사업자가 운영하는 인프라를 이용하므로 아래와 같이 개인정보가 국외로
        이전됩니다. Google Analytics로의 이전은 이용자가 동의한 경우에만 이루어지며, 그 밖의 이전은
        서비스 제공 계약을 이행하는 데 필요한 처리위탁·보관입니다.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm border border-border">
          <thead className="bg-muted">
            <tr>
              <th className="px-3 py-2 text-left border-b border-border">이전받는 자(연락처)</th>
              <th className="px-3 py-2 text-left border-b border-border">국가</th>
              <th className="px-3 py-2 text-left border-b border-border">이전 항목</th>
              <th className="px-3 py-2 text-left border-b border-border">이용 목적</th>
              <th className="px-3 py-2 text-left border-b border-border">보유 및 이용기간</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-3 py-2 align-top border-b border-border">
                Google LLC — Firebase (googlekrsupport@google.com)
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                미국·아시아 등 Google Cloud 리전
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                계정 정보, 커플 연결 정보, 가계부 정보, 첨부 이미지, 의견 보내기 내용, 푸시 알림
                토큰
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                인증, 데이터 저장, 푸시 알림 발송
              </td>
              <td className="px-3 py-2 align-top border-b border-border">3조와 동일</td>
            </tr>
            <tr>
              <td className="px-3 py-2 align-top border-b border-border">
                Google LLC — Google Analytics (googlekrsupport@google.com)
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                미국 등 Google 데이터센터 소재 국가
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                1조 다항의 서비스 이용 기록
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                이용 통계 분석 및 기능 개선 (동의한 경우)
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                마지막 이용일부터 최대 14개월
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 align-top border-b border-border">
                Vercel Inc. (privacy@vercel.com)
              </td>
              <td className="px-3 py-2 align-top border-b border-border">미국</td>
              <td className="px-3 py-2 align-top border-b border-border">
                접속 로그, IP 주소, 브라우저/기기 정보, 로그인 상태 정보, AI 기능을 이용할 때 서버를
                거쳐 전달되는 가계부 텍스트·말랑이와 나눈 대화·첨부 이미지
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                웹 호스팅 및 콘텐츠 전송, AI 기능 등의 요청 처리
              </td>
              <td className="px-3 py-2 align-top border-b border-border">3조와 동일</td>
            </tr>
            <tr>
              <td className="px-3 py-2 align-top border-b border-border">
                OpenAI, L.L.C. (
                <a
                  href="https://openai.com/policies/kr-privacy-policy/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  대한민국 개인정보 처리방침
                </a>
                에 적힌 연락처)
              </td>
              <td className="px-3 py-2 align-top border-b border-border">미국</td>
              <td className="px-3 py-2 align-top border-b border-border">
                가계부 텍스트, 말랑이와 나눈 대화, AI 기능에 첨부한 이미지
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                AI 기능 제공 (6조 참고)
              </td>
              <td className="px-3 py-2 align-top border-b border-border">
                OpenAI 정책에 따라 일정 기간 후 파기
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul className="mt-3 list-disc pl-5 space-y-1">
        <li>
          <strong>이전 시기 및 방법</strong>: 서비스를 이용하는 때에 HTTPS(TLS) 암호화 통신으로 전송
        </li>
        <li>
          <strong>Google Analytics 이전을 거부하는 방법</strong>:{' '}
          <strong>설정 &gt; 이용 기록 보내기</strong>를 끄거나 처음부터 동의하지 않으면 됩니다.
          거부해도 서비스의 모든 기능을 똑같이 이용할 수 있습니다.
        </li>
        <li>
          <strong>그 밖의 이전을 거부하는 방법</strong>: OpenAI로의 이전은 말랑이 대화 등 AI 기능을
          이용하지 않으면 이루어지지 않습니다. Firebase와 Vercel로의 이전은 서비스 제공에 꼭
          필요하므로, 거부하려면 회원 탈퇴를 하거나 14조의 이메일로 요청할 수 있으며 이 경우
          서비스를 이용할 수 없습니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">6. AI 기능 관련 개인정보 처리</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          서비스는 가계부 자동 분류, 태그 추천, 지출 분석 등 AI 기반 부가 기능을 제공하며, 이를 위해
          이용자가 입력한 가계부 텍스트의 일부를 OpenAI API로 전송할 수 있습니다.
        </li>
        <li>
          또한 가계부 점검(결산) 기능에서 이용자가 카드·계좌 거래 명세 이미지를 첨부하면, 해당
          이미지에 포함된 내역을 자동으로 인식(OCR)·분류하기 위해 이미지를 OpenAI API로 전송합니다.
          전송된 이미지는 내역 추출·분석 목적으로만 사용되며, 점검 완료 시 서비스의 파일 저장소에서
          즉시 삭제됩니다.
        </li>
        <li>
          OpenAI의 정책에 따라 API 호출로 전달된 데이터(텍스트 및 이미지)는 모델 학습에 이용되지
          않으며, OpenAI 측에서도 일정 기간 후 파기됩니다.
        </li>
        <li>
          거래 명세 이미지에는 가맹점명·거래금액·일부 마스킹된 카드/계좌 번호 등 금융거래 정보가
          포함될 수 있으며, 서비스는 이를 가계부 점검이라는 명시된 목적 외로 이용하지 않습니다.
          주민등록번호 등 고유식별정보는 수집하지 않으며, 이용자께서도 점검에 불필요한 민감정보가
          노출되지 않도록 주의해 주시기를 권장합니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">7. 커플 간 정보 공유에 관한 사항</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>공유 범위</strong>: 커플 연결이 완료되면 양측 이용자가 입력한 가계부 내역(금액,
          카테고리, 메모, 거래일자), 점검 완료 전까지 첨부된 거래 명세 이미지가 커플 구성원 간
          공유됩니다.
        </li>
        <li>
          <strong>접근 제한</strong>: 공유된 정보는 Firestore 보안 규칙에 의해 동일 커플
          구성원에게만 접근이 허용됩니다.
        </li>
        <li>
          <strong>동의 간주</strong>: 커플 연결은 양측의 상호 동의(초대 코드 입력) 하에 이루어지며,
          연결 시 본 조항의 정보 공유에 동의한 것으로 간주됩니다.
        </li>
        <li>
          <strong>탈퇴 시 처리</strong>: 회원 탈퇴 시 본인 계정 정보는 파기되지만, 커플로 함께 만든
          콘텐츠는 상대방의 정상적인 서비스 이용을 위해 유지될 수 있습니다.
        </li>
        <li>
          <strong>면책</strong>: 커플 상대방이 공유 정보를 캡처·복사하여 외부에 유출한 경우에
          대해서는 운영자가 책임지지 않습니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">8. 정보주체의 권리와 행사 방법</h2>
      <p>이용자는 다음과 같은 권리를 행사할 수 있습니다.</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>개인정보 열람 요구</li>
        <li>개인정보 정정·삭제 요구</li>
        <li>개인정보 처리 정지 요구</li>
        <li>회원 탈퇴(개인정보 삭제)</li>
      </ul>
      <p className="mt-3">
        <strong>행사 방법</strong>:
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          회원 탈퇴는 앱 내 <strong>설정 &gt; 계정 &gt; 회원탈퇴</strong> 메뉴에서 직접 진행할 수
          있으며, 탈퇴 시 본인의 계정 정보는 즉시 삭제됩니다.
        </li>
        <li>
          그 외 열람·정정·처리정지 요청은 아래 9조의 이메일을 통해 요청할 수 있으며, 운영자는 요청
          접수 후 합리적인 기간 내에 회신합니다.
        </li>
        <li>푸시 알림 수신은 기기 설정에서 언제든 해제할 수 있습니다.</li>
        <li>
          이용 기록 수집 동의는 <strong>설정 &gt; 이용 기록 보내기</strong>에서 언제든 철회할 수
          있습니다. 이미 수집된 기록의 삭제는 이메일로 요청할 수 있습니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">9. 개인정보의 파기 절차 및 방법</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          회원 탈퇴, 서비스 종료 등 처리 목적이 달성된 개인정보는 지체 없이 파기합니다. 법령에 따라
          보존이 필요한 경우 별도 DB로 분리 보관 후 파기합니다.
        </li>
        <li>
          전자적 파일 형태의 정보는 복구 및 재생이 불가능한 방법으로 영구 삭제하며, 종이 문서는
          분쇄하거나 소각합니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">10. 개인정보의 안전성 확보 조치</h2>

      <h3 className="mt-3 font-semibold">가. 기술적 대책</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>모든 통신 구간은 HTTPS(TLS) 암호화로 보호됩니다.</li>
        <li>
          저장 데이터는 Google Cloud(Firestore, Storage)의 기본 암호화 정책 (AES-256 등)에 따라
          보관됩니다.
        </li>
        <li>
          Firestore 보안 규칙을 통해 각 커플 단위로 데이터 접근을 격리하며, 본인 또는 동일 커플
          구성원만 접근할 수 있도록 제한합니다.
        </li>
        <li>인증은 Google·Apple 로그인에 위임하여 자체 비밀번호를 저장하지 않습니다.</li>
      </ul>

      <h3 className="mt-3 font-semibold">나. 관리적 대책</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>운영 권한이 부여된 최소한의 인원만 개인정보에 접근합니다.</li>
        <li>
          Google Cloud Console 등 운영 콘솔의 접근 기록은 클라우드 사업자의 감사 로그를 통해
          보관됩니다.
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">11. 앱 권한 및 자동 수집 장치</h2>

      <h3 className="mt-3 font-semibold">가. 쿠키 등 자동 수집 장치</h3>
      <p>
        서비스는 로그인 상태 유지를 위해 인증 세션 쿠키(
        <code>uandi-auth</code>)를 사용합니다. 브라우저 설정에서 쿠키 저장을 거부할 경우 로그인
        기능이 제한될 수 있습니다.
      </p>
      <p className="mt-2">
        서비스 이용 통계를 분석하기 위한 Google Analytics(Google Analytics for Firebase)는 이용자가
        「이용 기록 보내기」에 동의한 경우에만 작동합니다. 이때 분석용 쿠키와 기기 내 저장소에
        무작위 식별자를 저장하며, 수집된 정보는 통계 형태로 이용하고 광고 목적으로 이용하지
        않습니다. 동의는 <strong>설정 &gt; 이용 기록 보내기</strong>에서 언제든 철회할 수 있으며,
        철회하면 전송을 멈추고 분석용 쿠키를 삭제합니다.
      </p>

      <h3 className="mt-3 font-semibold">나. 앱 권한</h3>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm border border-border">
          <thead className="bg-muted">
            <tr>
              <th className="px-3 py-2 text-left border-b border-border">권한</th>
              <th className="px-3 py-2 text-left border-b border-border">목적</th>
              <th className="px-3 py-2 text-left border-b border-border">필수 여부</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-3 py-2 border-b border-border">네트워크 접근</td>
              <td className="px-3 py-2 border-b border-border">서비스 이용</td>
              <td className="px-3 py-2 border-b border-border">필수</td>
            </tr>
            <tr>
              <td className="px-3 py-2 border-b border-border">사진·파일 접근</td>
              <td className="px-3 py-2 border-b border-border">
                가계부 점검용 거래 명세 이미지 첨부
              </td>
              <td className="px-3 py-2 border-b border-border">선택</td>
            </tr>
            <tr>
              <td className="px-3 py-2">알림</td>
              <td className="px-3 py-2">푸시 알림 수신</td>
              <td className="px-3 py-2">선택</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm">
        선택 권한에 동의하지 않아도 서비스의 기본 이용은 가능하나, 해당 기능은 제한될 수 있습니다.
      </p>

      <h2 className="mt-8 text-lg font-semibold">12. 만 14세 미만 아동의 개인정보</h2>
      <p>
        서비스는 만 14세 미만 아동의 회원가입을 받지 않습니다. 만 14세 미만임이 확인된 경우 즉시
        계정과 개인정보를 삭제합니다.
      </p>

      <h2 className="mt-8 text-lg font-semibold">13. 앱스토어 정책 준수</h2>
      <p>본 서비스는 다음 정책을 준수합니다.</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Google Play Developer Policy</li>
        <li>Google Play Developer Distribution Agreement</li>
        <li>Android 개인정보보호 정책</li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">14. 개인정보 보호책임자 및 문의처</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong>개인정보 보호책임자</strong>: {OPERATOR_NAME}
        </li>
        <li>
          <strong>이메일</strong>:{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary underline">
            {CONTACT_EMAIL}
          </a>
        </li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">15. 권익침해 구제 방법</h2>
      <p>개인정보 침해에 대한 신고 및 상담은 아래 기관으로 문의할 수 있습니다.</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>개인정보침해신고센터 (한국인터넷진흥원) — privacy.kisa.or.kr / 국번없이 118</li>
        <li>개인정보분쟁조정위원회 — kopico.go.kr / 1833-6972</li>
        <li>대검찰청 사이버수사과 — spo.go.kr / 국번없이 1301</li>
        <li>경찰청 사이버수사국 — ecrm.police.go.kr / 국번없이 182</li>
      </ul>

      <h2 className="mt-8 text-lg font-semibold">16. 개인정보처리방침의 변경</h2>
      <p>
        본 방침은 법령·서비스 변경에 따라 개정될 수 있으며, 변경 시 서비스 공지사항 또는 앱 내
        안내를 통해 사전에 고지합니다. 중요한 변경의 경우 최소 7일 전에 안내합니다.
      </p>

      <p className="mt-8 text-sm text-muted-foreground">
        본 방침은 {EFFECTIVE_DATE}부터 적용됩니다.
      </p>
    </>
  );
}

export const privacyKo: LegalDocument = {
  title: '개인정보처리방침',
  description: '말랑 가계부 서비스의 개인정보처리방침입니다.',
  Body: PrivacyPolicyBody,
};
