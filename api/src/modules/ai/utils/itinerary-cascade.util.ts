/**
 * Dồn giờ tuần tự (Deterministic Time Cascade) cho các địa điểm trong ngày.
 * - fromOrderIndex === 0: mốc neo bắt đầu từ dayStartTime (hoặc 08:00 nếu chưa set).
 * - fromOrderIndex > 0: mốc neo từ điểm đứng trước (orderIndex - 1).
 * - buffer: 20 phút di chuyển giữa 2 địa điểm.
 * - Kiểm tra tràn ngày (Overflow Check) kết hợp returnDepartureTime ngày cuối hoặc sau 22:30.
 */
export async function cascadePlacesInDay(
  tx: Prisma.TransactionClient,
  dayId: number,
  fromOrderIndex: number = 0,
): Promise<{ overflowWarning?: string }> {
  const day = await tx.tripDay.findUnique({
    where: { id: dayId },
    include: {
      trip: {
        select: {
          returnDepartureTime: true,
          days: { select: { id: true, dayNumber: true }, orderBy: { dayNumber: 'asc' } },
        },
      },
      places: { orderBy: { orderIndex: 'asc' } },
    },
  });

  if (!day || !day.places || day.places.length === 0) {
    return {};
  }

  const places = day.places;
  let cursor: Date;

  const validDayStart =
    day.dayStartTime && !isNaN(new Date(day.dayStartTime).getTime())
      ? new Date(day.dayStartTime)
      : new Date('2027-01-01T08:00:00+07:00');

  if (fromOrderIndex <= 0) {
    cursor = new Date(validDayStart);
  } else {
    const prevPlace =
      places.find((p) => p.orderIndex === fromOrderIndex - 1) || places[fromOrderIndex - 1];
    if (prevPlace && prevPlace.arrivalTime && !isNaN(new Date(prevPlace.arrivalTime).getTime())) {
      const prevDuration = prevPlace.duration ?? 60;
      cursor = new Date(new Date(prevPlace.arrivalTime).getTime() + (prevDuration + 20) * 60000);
    } else {
      cursor = new Date(validDayStart);
    }
  }

  if (isNaN(cursor.getTime())) {
    cursor = new Date(validDayStart);
  }

  for (let i = 0; i < places.length; i++) {
    const place = places[i];
    if (place.orderIndex < fromOrderIndex) {
      continue;
    }

    const newArrival = new Date(cursor);
    const currTime = place.arrivalTime ? new Date(place.arrivalTime).getTime() : NaN;
    if (isNaN(currTime) || Math.abs(currTime - newArrival.getTime()) > 1000) {
      await tx.tripPlace.update({
        where: { id: place.id },
        data: { arrivalTime: newArrival },
      });
    }

    place.arrivalTime = newArrival;
    const duration =
      typeof place.duration === 'number' && !isNaN(place.duration) ? place.duration : 60;
    cursor = new Date(cursor.getTime() + (duration + 20) * 60000);
  }

  // Kiểm tra tràn ngày (Overflow Check)
  let overflowWarning: string | undefined;
  const lastPlace = places[places.length - 1];
  if (lastPlace && lastPlace.arrivalTime) {
    const lastDuration = lastPlace.duration ?? 60;
    const endOfDay = new Date(new Date(lastPlace.arrivalTime).getTime() + lastDuration * 60000);
    const endMinutes = endOfDay.getHours() * 60 + endOfDay.getMinutes();

    const tripDays = day.trip?.days || [];
    const isLastDay = tripDays.length > 0 && tripDays[tripDays.length - 1].id === day.id;
    const returnTime = day.trip?.returnDepartureTime;

    if (isLastDay && returnTime) {
      const match = returnTime.match(/(\d{1,2}):(\d{2})/);
      if (match) {
        const returnMinutes = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
        const threshold = returnMinutes - 120; // ít nhất 2 tiếng trước giờ về
        if (endMinutes > threshold) {
          overflowWarning = `Lịch trình ngày cuối kết thúc sát hoặc sau giờ xuất phát về (${returnTime}). Cần kết thúc trước ít nhất 2 tiếng.`;
        }
      }
    } else if (endMinutes > 22 * 60 + 30) {
      overflowWarning = `Lịch trình ngày này kết thúc khá muộn (sau 22:30).`;
    }
  }

  // Luôn tăng version của ngày khi có thay đổi nội dung/thứ tự/thời gian các điểm
  await tx.tripDay.update({
    where: { id: dayId },
    data: { version: { increment: 1 } },
  });

  return { overflowWarning };
}
import { Prisma } from '@prisma/client';

