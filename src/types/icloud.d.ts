declare module 'tsdav' {
    export class DAVClient {
        constructor(config: any);
        login(): Promise<void>;
        fetchCalendars(): Promise<any[]>;
        fetchCalendarObjects(args: { calendar: any }): Promise<any[]>;
        createCalendarObject(args: { calendar: any, filename: string, iCalendarData: string }): Promise<void>;
    }
}
